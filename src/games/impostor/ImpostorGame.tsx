import React, { useEffect, useRef, useState } from 'react';
import { IMPOSTOR_WORDS } from '../../../server/partyGamesLogic';
import type { ImpostorPublicState } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type ImpostorMode = 'local' | 'online';

interface ImpostorGameProps {
  mode: ImpostorMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

interface LocalImpostorState {
  phase: 'setup' | 'reveal' | 'debate' | 'voting' | 'impostor_guess' | 'finished';
  playerCount: number;
  impostorSeats: number[];
  category: string;
  secretWord: string;
  alive: boolean[];
  peekIdx: number;
  peekVisible: boolean;
  caughtSeat: number | null;
  winnerSide: 'citizens' | 'impostor' | null;
  statusText: string;
}

function createLocalMatch(playerCount: number): LocalImpostorState {
  const pick = IMPOSTOR_WORDS[Math.floor(Math.random() * IMPOSTOR_WORDS.length)];
  const impCount = playerCount >= 7 ? 2 : 1;
  const seats = Array.from({ length: playerCount }, (_, i) => i);
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [seats[i], seats[j]] = [seats[j], seats[i]];
  }
  return {
    phase: 'reveal',
    playerCount,
    impostorSeats: seats.slice(0, impCount),
    category: pick.category,
    secretWord: pick.word,
    alive: Array(playerCount).fill(true),
    peekIdx: 0,
    peekVisible: false,
    caughtSeat: null,
    winnerSide: null,
    statusText: `Categoría: ${pick.category} · Pasa el dispositivo por orden`,
  };
}

export const ImpostorGame: React.FC<ImpostorGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'impostor',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const [localCount, setLocalCount] = useState(4);
  const [local, setLocal] = useState<LocalImpostorState>(() => createLocalMatch(4));
  const [clueInput, setClueInput] = useState('');
  const [guessInput, setGuessInput] = useState('');
  const [hideMyCard, setHideMyCard] = useState(false);

  const onlineRecordedKeyRef = useRef('');

  const onlineState: ImpostorPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'impostor'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'local') {
      setLocal(createLocalMatch(localCount));
    }
  }, [localCount, mode, restartNonce]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (3–8 jugadores)');
      else onMetaChange(`Ronda ${onlineState.round} · ${onlineState.category || 'En espera'}`);
    } else {
      onMetaChange(`Presencial ${local.playerCount}J · ${local.category}`);
    }
  }, [local.category, local.playerCount, mode, onMetaChange, onlineState]);

  const recordStats = (won: boolean, awardXoin = false) => {
    const next = storageService.updateStats((prev) => ({
      ...prev,
      impostor: {
        played: prev.impostor.played + 1,
        won: prev.impostor.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
    if (awardXoin && won) {
      storageService.addXoin(25, 'Victoria en El Impostor');
    }
  };

  useEffect(() => {
    if (mode !== 'online' || !onlineState || !online.room) {
      onlineRecordedKeyRef.current = '';
      return;
    }
    if (onlineState.phase === 'finished') {
      const key = `${online.room.roomCode}-${onlineState.round}-${onlineState.secretWord}-${onlineState.winnerSide}`;
      if (onlineRecordedKeyRef.current !== key) {
        onlineRecordedKeyRef.current = key;
        const won =
          (onlineState.winnerSide === 'impostor' && onlineState.myRole === 'impostor') ||
          (onlineState.winnerSide === 'citizens' && onlineState.myRole !== 'impostor');
        recordStats(won, true);
      }
    } else {
      onlineRecordedKeyRef.current = '';
    }
  }, [mode, onlineState, online.room]);

  if (mode === 'online') {
    if (
      !online.room ||
      !onlineState ||
      onlineState.phase === 'waiting' ||
      online.room.playerCount < online.room.minPlayers
    ) {
      return (
        <OnlineRoomLobby
          gameId="impostor"
          gameName="El Impostor"
          subtitle="Sala temporal para 3–8 jugadores · Sin registro"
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
    const isImp = onlineState.myRole === 'impostor';

    return (
      <div className="w-full h-full flex flex-col max-w-3xl mx-auto px-2.5 sm:px-6 pb-2 gap-2 overflow-hidden">
        <OnlineRoomBar
          gameId="impostor"
          gameName="El Impostor"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        {/* Secret Role Card */}
        <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 sm:p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Tu tarjeta secreta · Categoría: {onlineState.category}
            </div>
            {hideMyCard ? (
              <div className="text-sm font-bold text-neutral-400 mt-0.5">Tarjeta oculta</div>
            ) : (
              <div className="mt-0.5">
                {isImp ? (
                  <span className="text-base sm:text-lg font-extrabold text-rose-600 dark:text-rose-400">
                    ERES EL IMPOSTOR (No conoces la palabra)
                  </span>
                ) : (
                  <span className="text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                    Palabra: {onlineState.secretWord}
                  </span>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              setHideMyCard((v) => !v);
            }}
            className="min-h-[38px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-200 shrink-0"
          >
            {hideMyCard ? 'Mostrar' : 'Ocultar'}
          </button>
        </div>

        {/* Status Banner */}
        <div className="shrink-0 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
          {onlineState.lastEventText}
        </div>

        {/* Players & Clues / Votes */}
        <div className="flex-1 min-h-0 overflow-y-auto native-scroll grid grid-cols-1 sm:grid-cols-2 gap-2 content-start">
          {onlineState.players.map((p) => {
            const isMe = p.seat === onlineState.mySeat;
            const revealedImp = onlineState.impostorSeats?.includes(p.seat);
            return (
              <div
                key={p.seat}
                className={`rounded-2xl border p-3 flex flex-col justify-between gap-2 ${
                  !p.alive
                    ? 'opacity-50 border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900'
                    : isMe
                    ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#1a1a1a]'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-950 dark:text-white">
                    Jugador {p.seat + 1} {isMe ? '(Tú)' : ''}
                    {!p.alive && ' · Expulsado'}
                    {revealedImp && ' · IMPOSTOR'}
                  </span>
                  <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    {onlineState.phase === 'voting'
                      ? p.hasVoted
                        ? 'Votó'
                        : 'Pensando'
                      : p.clue
                      ? 'Pista lista'
                      : p.alive
                      ? 'Esperando'
                      : 'Fuera'}
                  </span>
                </div>

                {p.clue && (
                  <div className="rounded-xl bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Pista: “{p.clue}”
                  </div>
                )}

                {onlineState.phase === 'voting' && p.alive && me?.alive && !me.hasVoted && (
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      online.sendAction({ type: 'impostor:vote', targetSeat: p.seat });
                    }}
                    className="min-h-[40px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold hover:opacity-90"
                  >
                    Votar expulsión
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Interactive Controls */}
        <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3">
          {onlineState.phase === 'clues' && me?.alive && (
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={clueInput}
                onChange={(e) => setClueInput(e.target.value.slice(0, 28))}
                placeholder="Tu pista breve..."
                className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-neutral-50 dark:bg-[#111] border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-950 dark:text-white"
              />
              <button
                type="button"
                disabled={!clueInput.trim()}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'impostor:clue', clue: clueInput });
                  setClueInput('');
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-40"
              >
                Enviar
              </button>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'impostor:call_vote' });
                }}
                className="min-h-[44px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 shrink-0"
              >
                Votar ya
              </button>
            </div>
          )}

          {onlineState.phase === 'voting' && me?.alive && !me.hasVoted && (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                online.sendAction({ type: 'impostor:vote', targetSeat: 'skip' });
              }}
              className="w-full min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200"
            >
              Omitir voto (Saltar ronda)
            </button>
          )}

          {onlineState.phase === 'voting' && me?.hasVoted && (
            <div className="text-center text-xs font-semibold text-neutral-500 dark:text-neutral-400 py-1.5">
              Voto registrado · Esperando al resto de jugadores...
            </div>
          )}

          {onlineState.phase === 'impostor_guess' && (
            isImp ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!guessInput.trim()) return;
                  soundService.tap();
                  online.sendAction({ type: 'impostor:guess_word', word: guessInput });
                  setGuessInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={guessInput}
                  onChange={(e) => setGuessInput(e.target.value)}
                  placeholder="Última oportunidad: ¿cuál es la palabra?"
                  className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-neutral-50 dark:bg-[#111] border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-950 dark:text-white"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold"
                >
                  Adivinar
                </button>
              </form>
            ) : (
              <div className="text-center text-xs font-semibold text-amber-600 dark:text-amber-400 py-1.5">
                El Impostor fue descubierto · Intentando adivinar la palabra...
              </div>
            )
          )}

          {onlineState.phase === 'finished' && (
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-neutral-950 dark:text-white">
                {onlineState.winnerSide === 'citizens'
                  ? '¡Victoria de los Ciudadanos!'
                  : '¡Victoria del Impostor!'}{' '}
                ({onlineState.secretWord})
                {((onlineState.winnerSide === 'impostor' && isImp) ||
                  (onlineState.winnerSide === 'citizens' && !isImp)) && (
                  <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-mono-tabular">
                    +25 Xoin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'room:rematch' });
                }}
                className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold shrink-0"
              >
                {onlineState.myRematchVoted ? `Esperando (${onlineState.rematchVotes})` : 'Revancha'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // LOCAL PASS-AND-PLAY MODE (3-8J)
  const localCurrentIsImp = local.impostorSeats.includes(local.peekIdx);

  return (
    <div className="w-full h-full flex flex-col max-w-2xl mx-auto px-3 sm:px-6 py-2 gap-2 overflow-hidden">
      {/* Player Count Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 sm:p-3">
        <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
          Jugadores presenciales:
        </span>
        <div className="flex items-center gap-1">
          {[3, 4, 5, 6, 7, 8].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                soundService.tap();
                setLocalCount(n);
                setLocal(createLocalMatch(n));
              }}
              className={`h-8 w-8 sm:h-9 sm:w-9 rounded-xl text-xs font-bold transition-colors ${
                localCount === n
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col justify-center overflow-y-auto native-scroll">
      {local.phase === 'reveal' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-4 sm:p-6 text-center space-y-3 sm:space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Categoría: {local.category} · Turno secreto
          </div>
          <h2 className="text-2xl font-extrabold text-neutral-950 dark:text-white">
            Jugador {local.peekIdx + 1}
          </h2>

          {local.peekVisible ? (
            <div className="rounded-2xl bg-neutral-100 dark:bg-neutral-900 p-5 space-y-2">
              {localCurrentIsImp ? (
                <>
                  <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                    ¡ERES EL IMPOSTOR!
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    Disimula que conoces la palabra de la categoría “{local.category}”.
                  </p>
                </>
              ) : (
                <>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">Palabra secreta:</div>
                  <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
                    {local.secretWord}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 p-6 text-xs text-neutral-500 dark:text-neutral-400">
              Asegúrate de que nadie mire la pantalla antes de revelar tu rol.
            </div>
          )}

          {!local.peekVisible ? (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setLocal((prev) => ({ ...prev, peekVisible: true }));
              }}
              className="w-full min-h-[46px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-bold"
            >
              Ver mi palabra secreta
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                soundService.step();
                setLocal((prev) => {
                  const nextIdx = prev.peekIdx + 1;
                  if (nextIdx >= prev.playerCount) {
                    return {
                      ...prev,
                      phase: 'debate',
                      peekVisible: false,
                      statusText: `Todos conocen su rol · Decid 1 pista cada uno y votad`,
                    };
                  }
                  return { ...prev, peekIdx: nextIdx, peekVisible: false };
                });
              }}
              className="w-full min-h-[46px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-bold"
            >
              {local.peekIdx + 1 >= local.playerCount ? 'Ocultar y empezar debate' : 'Ocultar y pasar móvil'}
            </button>
          )}
        </div>
      )}

      {local.phase === 'debate' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-5 space-y-4">
          <div className="text-center space-y-1">
            <div className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              Categoría: {local.category}
            </div>
            <h3 className="text-lg font-bold text-neutral-950 dark:text-white">
              Ronda de pistas y votación
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Cada jugador dice una palabra relacionada en voz alta. Cuando estéis listos, expulsad al sospechoso:
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {local.alive.map((isAlive, idx) =>
              isAlive ? (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    const isImp = local.impostorSeats.includes(idx);
                    if (isImp) {
                      setLocal((prev) => ({
                        ...prev,
                        alive: prev.alive.map((a, i) => (i === idx ? false : a)),
                        caughtSeat: idx,
                        phase: 'impostor_guess',
                        statusText: `¡Jugador ${idx + 1} era el Impostor! Tiene 1 intento`,
                      }));
                    } else {
                      const nextAlive = local.alive.map((a, i) => (i === idx ? false : a));
                      const remImps = local.impostorSeats.filter((s) => nextAlive[s]).length;
                      const remCits = nextAlive.filter((a, s) => a && !local.impostorSeats.includes(s)).length;
                      if (remImps >= remCits) {
                        soundService.error();
                        recordStats(false);
                        setLocal((prev) => ({
                          ...prev,
                          alive: nextAlive,
                          phase: 'finished',
                          winnerSide: 'impostor',
                          statusText: `J${idx + 1} era inocente · ¡Gana el Impostor!`,
                        }));
                      } else {
                        setLocal((prev) => ({
                          ...prev,
                          alive: nextAlive,
                          statusText: `J${idx + 1} era ciudadano inocente · Seguid debatiendo`,
                        }));
                      }
                    }
                  }}
                  className="min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Expulsar J{idx + 1}
                </button>
              ) : (
                <div
                  key={idx}
                  className="min-h-[44px] rounded-xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-xs text-neutral-400"
                >
                  J{idx + 1} expulsado
                </div>
              )
            )}
          </div>
          <p className="text-xs text-center font-medium text-neutral-600 dark:text-neutral-300">
            {local.statusText}
          </p>
        </div>
      )}

      {local.phase === 'impostor_guess' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-5 space-y-3 text-center">
          <h3 className="text-base font-bold text-neutral-950 dark:text-white">
            ¡J{(local.caughtSeat ?? 0) + 1} era el Impostor!
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Si adivina la palabra secreta de “{local.category}” gana la partida:
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const norm = (s: string) =>
                s.trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
              const hit = norm(guessInput) === norm(local.secretWord);
              if (hit) soundService.error();
              else soundService.win();
              recordStats(!hit);
              setLocal((prev) => ({
                ...prev,
                phase: 'finished',
                winnerSide: hit ? 'impostor' : 'citizens',
                statusText: hit
                  ? `¡Acertó "${local.secretWord}"! Victoria del Impostor`
                  : `Falló · La palabra era "${local.secretWord}". ¡Ganan los Ciudadanos!`,
              }));
              setGuessInput('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={guessInput}
              onChange={(e) => setGuessInput(e.target.value)}
              placeholder="Escribe la palabra..."
              className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl bg-neutral-50 dark:bg-[#111] border border-neutral-300 dark:border-neutral-700 text-xs font-semibold"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
            >
              Comprobar
            </button>
          </form>
        </div>
      )}

      {local.phase === 'finished' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-6 text-center space-y-3">
          <h3 className="text-lg font-extrabold text-neutral-950 dark:text-white">
            {local.winnerSide === 'citizens' ? '¡Ganan los Ciudadanos!' : '¡Gana el Impostor!'}
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-300">{local.statusText}</p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Impostor(es): {local.impostorSeats.map((s) => `J${s + 1}`).join(', ')} · Palabra: {local.secretWord}
          </p>
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              setLocal(createLocalMatch(localCount));
            }}
            className="min-h-[44px] px-5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
          >
            Nueva partida
          </button>
        </div>
      )}
      </div>
    </div>
  );
};
