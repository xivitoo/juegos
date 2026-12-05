import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CLUEDO_BOARD_SIZE,
  CLUEDO_ROOMS,
  CLUEDO_SUSPECTS,
  CLUEDO_WEAPONS,
  computeCluedoReachable,
  getCluedoCardName,
  getCluedoCellRoom,
  getCluedoRoomMeta,
  isCluedoCorridor,
} from '../../../server/cluedoBilliardsLogic';
import type {
  CluedoPublicState,
  CluedoRoomId,
  CluedoSuspectId,
  CluedoWeaponId,
} from '../../../server/extraTypes';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';

interface CluedoGameProps {
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

type NoteMark = 'unknown' | 'ruled_out' | 'suspect';
type CluedoSideTab = 'clues' | 'notebook' | 'log';

const CATEGORY_LABELS: Record<'suspect' | 'weapon' | 'room', string> = {
  suspect: 'Sospechoso',
  weapon: 'Arma',
  room: 'Estancia',
};

export const CluedoGame: React.FC<CluedoGameProps> = ({
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [sideTab, setSideTab] = useState<CluedoSideTab>('clues');
  const [suggestSuspect, setSuggestSuspect] = useState<CluedoSuspectId>('scarlett');
  const [suggestWeapon, setSuggestWeapon] = useState<CluedoWeaponId>('candlestick');
  const [accuseOpen, setAccuseOpen] = useState(false);
  const [accuseSuspect, setAccuseSuspect] = useState<CluedoSuspectId>('scarlett');
  const [accuseWeapon, setAccuseWeapon] = useState<CluedoWeaponId>('candlestick');
  const [accuseRoom, setAccuseRoom] = useState<CluedoRoomId>('kitchen');
  const [manualNotes, setManualNotes] = useState<Record<string, NoteMark>>({});
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const recordedKeyRef = useRef('');
  const matchSignatureRef = useRef('');

  const online = useOnlineRoom({
    gameId: 'cluedo',
    initialRoomCode,
    onInitialRoomConsumed,
    onGameError: (msg) => {
      setErrorToast(msg);
      soundService.error();
      window.setTimeout(() => setErrorToast(null), 2600);
    },
  });

  const state: CluedoPublicState | null =
    online.room?.snapshot.gameId === 'cluedo' ? online.room.snapshot.state : null;

  // Reset notebook marks when a new deal / room begins
  useEffect(() => {
    if (!state || !online.room) return;
    const sig = `${online.room.roomCode}-${state.myCards.map((c) => c.id).join(',')}`;
    if (state.phase !== 'waiting' && matchSignatureRef.current !== sig) {
      matchSignatureRef.current = sig;
      setManualNotes({});
      setAccuseOpen(false);
    }
  }, [state, online.room]);

  useEffect(() => {
    if (!state || state.phase === 'waiting') {
      onMetaChange('Cluedo Online (2–6J)');
    } else if (state.phase === 'finished') {
      const winner = state.players.find((p) => p.seat === state.winnerSeat);
      onMetaChange(winner ? `Resuelto por ${winner.name}` : 'Caso sin resolver');
    } else {
      const turnPlayer = state.players.find((p) => p.seat === state.turnSeat);
      onMetaChange(`Ronda ${state.round} · ${turnPlayer?.name || 'Turno'}`);
    }
  }, [state, onMetaChange]);

  // Stats + Xoin reward when finished
  useEffect(() => {
    if (!state || !online.room) {
      recordedKeyRef.current = '';
      return;
    }
    const key = `${online.room.roomCode}-${state.phase}-${state.round}-${state.winnerSeat}`;
    if (state.phase === 'finished' && recordedKeyRef.current !== key) {
      recordedKeyRef.current = key;
      const won = state.winnerSeat === state.mySeat;
      if (won) {
        soundService.win();
        storageService.addXoin(25, 'Victoria en Cluedo');
      } else {
        soundService.error();
      }
      const next = storageService.updateStats((prev) => ({
        ...prev,
        cluedo: {
          played: prev.cluedo.played + 1,
          won: prev.cluedo.won + (won ? 1 : 0),
        },
      }));
      onStatsChange(next);
    }
  }, [state, online.room, onStatsChange]);

  // Auto-known cards (mine + secret clues revealed to me)
  const autoKnownIds = useMemo(() => {
    const set = new Set<string>();
    if (!state) return set;
    for (const c of state.myCards) set.add(c.id);
    for (const clue of state.mySecretClues) set.add(clue.card.id);
    return set;
  }, [state]);

  const me = useMemo(() => {
    if (!state) return null;
    return state.players.find((p) => p.seat === state.mySeat) || null;
  }, [state]);

  const isMyTurn = Boolean(state && me && !me.eliminated && state.turnSeat === state.mySeat);

  const reachable = useMemo(() => {
    if (!state || !me || !isMyTurn || state.phase !== 'move') {
      return { corridorCells: new Set<string>(), rooms: new Set<CluedoRoomId>() };
    }
    const occupied = new Set<string>();
    for (const p of state.players) {
      if (p.seat !== me.seat && p.roomId === null) {
        occupied.add(`${p.r},${p.c}`);
      }
    }
    return computeCluedoReachable(me.r, me.c, me.roomId, state.stepsLeft, occupied);
  }, [state, me, isMyTurn]);

  if (!online.room || !state || state.phase === 'waiting') {
    return (
      <OnlineRoomLobby
        gameId="cluedo"
        gameName="Cluedo"
        subtitle="Sala temporal para 2–6 jugadores · Solo modalidad Online"
        connState={online.connState}
        room={online.room}
        errorMsg={online.errorMsg}
        onCreateRoom={online.createRoom}
        onJoinRoom={online.joinRoom}
        onLeaveRoom={online.leaveRoom}
        onStartRoom={online.startRoom}
        playerName={online.playerName}
        onPlayerNameChange={online.updatePlayerName}
        lobbyExtra={
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 px-3 py-2.5 text-xs text-neutral-600 dark:text-neutral-300 space-y-1">
            <div className="font-semibold text-neutral-900 dark:text-white">
              Sobre del crimen secreto en el servidor
            </div>
            <p className="text-[11px] leading-relaxed">
              Cada detective recibe sus cartas secretas y una libreta privada. Tira 2 dados, entra en estancias, usa pasadizos secretos y deduce quién, con qué y dónde.
            </p>
          </div>
        }
      />
    );
  }

  const turnPlayer = state.players.find((p) => p.seat === state.turnSeat);
  const mySuspectMeta = me ? CLUEDO_SUSPECTS.find((s) => s.id === me.suspectId) : null;
  const currentRoomMeta = me?.roomId ? getCluedoRoomMeta(me.roomId) : null;
  const passageTargetMeta = currentRoomMeta?.passageTo
    ? getCluedoRoomMeta(currentRoomMeta.passageTo)
    : null;

  const canSuggest = Boolean(
    isMyTurn &&
      me?.roomId &&
      !state.suggestedThisTurn &&
      (state.phase === 'action' || (state.phase === 'roll' && me.pulledIntoRoom))
  );
  const canUsePassage = Boolean(
    isMyTurn &&
      passageTargetMeta &&
      (state.phase === 'roll' || state.phase === 'move')
  );
  const canEndTurn = Boolean(isMyTurn && (state.phase === 'action' || state.phase === 'move'));
  const canAccuse = Boolean(
    isMyTurn && (state.phase === 'roll' || state.phase === 'move' || state.phase === 'action')
  );

  const isRefutingForMe = Boolean(
    state.phase === 'refuting' &&
      state.pendingSuggestion &&
      state.pendingSuggestion.refuterSeat === state.mySeat
  );

  const toggleNote = (id: string) => {
    if (autoKnownIds.has(id)) return;
    soundService.tap();
    setManualNotes((prev) => {
      const cur = prev[id] || 'unknown';
      const next: NoteMark =
        cur === 'unknown' ? 'ruled_out' : cur === 'ruled_out' ? 'suspect' : 'unknown';
      return { ...prev, [id]: next };
    });
  };

  const getNoteMark = (id: string): NoteMark => {
    if (autoKnownIds.has(id)) return 'ruled_out';
    return manualNotes[id] || 'unknown';
  };

  // Group suspect tokens by coordinate for clean non-overlapping display
  const tokensAt = (r: number, c: number) =>
    CLUEDO_SUSPECTS.filter((s) => {
      const pos = state.suspectPositions[s.id];
      return pos && pos.r === r && pos.c === c;
    });

  const handleCellClick = (r: number, c: number) => {
    if (!isMyTurn || state.phase !== 'move') return;
    const roomId = getCluedoCellRoom(r, c);
    if (roomId) {
      if (!reachable.rooms.has(roomId)) return;
      soundService.step();
      online.sendAction({ type: 'cluedo:move', r, c });
      return;
    }
    if (reachable.corridorCells.has(`${r},${c}`)) {
      soundService.step();
      online.sendAction({ type: 'cluedo:move', r, c });
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto native-scroll px-2.5 sm:px-6 py-2">
      <div className="w-full max-w-6xl mx-auto space-y-2.5">
        <OnlineRoomBar
          gameId="cluedo"
          gameName="Cluedo"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        {errorToast && (
          <div className="rounded-xl bg-red-600 text-white px-3 py-2 text-xs font-semibold shadow-sm">
            {errorToast}
          </div>
        )}

        {/* Players + Turn Status Strip */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#171717]/95 p-2.5 sm:p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {mySuspectMeta && (
                <span
                  className="h-3.5 w-3.5 rounded-full ring-2 ring-black/20 dark:ring-white/30 shrink-0"
                  style={{ backgroundColor: mySuspectMeta.color }}
                  title={mySuspectMeta.name}
                />
              )}
              <div className="text-xs sm:text-sm font-bold text-neutral-950 dark:text-white truncate">
                {state.phase === 'finished'
                  ? state.winnerSeat !== null
                    ? `¡Caso resuelto por ${
                        state.players.find((p) => p.seat === state.winnerSeat)?.name || 'Detective'
                      }!`
                    : 'Caso cerrado sin ganador'
                  : isMyTurn
                  ? `Tu turno (${mySuspectMeta?.name || ''})`
                  : `Turno de ${turnPlayer?.name || 'Detective'}`}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {state.dice && (
                <div className="flex items-center gap-1 font-mono-tabular text-xs font-bold px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100">
                  <span>🎲 {state.dice[0]}</span>
                  <span>+</span>
                  <span>{state.dice[1]}</span>
                  <span className="text-neutral-500 dark:text-neutral-400">
                    = {state.dice[0] + state.dice[1]}
                  </span>
                </div>
              )}
              <span className="font-mono-tabular text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                Ronda {state.round}
              </span>
            </div>
          </div>

          <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-snug">
            {state.lastEventText}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {state.players.map((p) => {
              const sus = CLUEDO_SUSPECTS.find((s) => s.id === p.suspectId);
              const active = state.phase !== 'finished' && state.turnSeat === p.seat;
              return (
                <div
                  key={p.seat}
                  className={`px-2 py-1 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                    active
                      ? 'border-neutral-900 dark:border-white bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 text-neutral-700 dark:text-neutral-300'
                  } ${p.eliminated ? 'opacity-50 line-through' : ''}`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-black/25 shrink-0"
                    style={{ backgroundColor: sus?.color || '#737373' }}
                  />
                  <span className="truncate max-w-[110px]">
                    {p.name}
                    {p.seat === state.mySeat ? ' (Tú)' : ''}
                  </span>
                  <span className="font-mono-tabular opacity-75">· {p.cardCount}c</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Main Workspace: Mansion Board + Right Controls/Notebook */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-3 items-start">
          {/* Left: Mansion Grid + Action Controls */}
          <div className="space-y-2.5 min-w-0">
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#171717]/95 p-2.5 sm:p-4">
              <div className="relative aspect-square w-full max-w-[440px] mx-auto grid grid-cols-11 grid-rows-11 gap-[2px] rounded-xl bg-neutral-200 dark:bg-neutral-800 p-1.5 select-none">
                {Array.from({ length: CLUEDO_BOARD_SIZE * CLUEDO_BOARD_SIZE }, (_, idx) => {
                  const r = Math.floor(idx / CLUEDO_BOARD_SIZE);
                  const c = idx % CLUEDO_BOARD_SIZE;
                  const roomId = getCluedoCellRoom(r, c);
                  const roomMeta = roomId ? getCluedoRoomMeta(roomId) : null;
                  const corridor = isCluedoCorridor(r, c);
                  const isCenter = Boolean(
                    roomMeta && roomMeta.centerR === r && roomMeta.centerC === c
                  );
                  const isPassageCorner = Boolean(
                    roomMeta?.passageTo &&
                      ((roomMeta.id === 'kitchen' && r === 0 && c === 0) ||
                        (roomMeta.id === 'conservatory' && r === 0 && c === 10) ||
                        (roomMeta.id === 'lounge' && r === 10 && c === 0) ||
                        (roomMeta.id === 'study' && r === 10 && c === 10))
                  );
                  const isDoorAdjacent =
                    corridor &&
                    CLUEDO_ROOMS.some((rm) => rm.doors.some(([dr, dc]) => dr === r && dc === c));
                  const isReachableCell =
                    (roomId && reachable.rooms.has(roomId)) ||
                    (corridor && reachable.corridorCells.has(`${r},${c}`));
                  const cellTokens = tokensAt(r, c);

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      disabled={!isReachableCell}
                      onClick={() => handleCellClick(r, c)}
                      aria-label={
                        roomMeta ? `${roomMeta.name}` : `Pasillo fila ${r + 1} columna ${c + 1}`
                      }
                      className={`relative rounded-[3px] flex items-center justify-center transition-all ${
                        roomMeta
                          ? isReachableCell
                            ? 'bg-emerald-100 dark:bg-emerald-950/70 ring-1 ring-emerald-500 cursor-pointer hover:brightness-95'
                            : 'bg-amber-50/90 dark:bg-[#23201c]'
                          : isReachableCell
                          ? 'bg-emerald-200 dark:bg-emerald-900/75 ring-1 ring-emerald-500 cursor-pointer hover:brightness-95'
                          : isDoorAdjacent
                          ? 'bg-neutral-50 dark:bg-[#191919] ring-1 ring-amber-400/50 dark:ring-amber-600/40'
                          : 'bg-neutral-100 dark:bg-[#141414]'
                      }`}
                    >
                      {isCenter && roomMeta && (
                        <span className="pointer-events-none z-10 text-[8px] sm:text-[9px] font-bold uppercase tracking-tight text-amber-950 dark:text-amber-100 bg-white/85 dark:bg-black/65 px-1 py-0.5 rounded shadow-xs whitespace-nowrap leading-none">
                          {roomMeta.name}
                        </span>
                      )}

                      {isPassageCorner && roomMeta?.passageTo && (
                        <span
                          title={`Pasadizo secreto a ${getCluedoRoomMeta(roomMeta.passageTo).name}`}
                          className="pointer-events-none text-[9px] font-bold text-amber-700 dark:text-amber-300"
                        >
                          ⇄
                        </span>
                      )}

                      {cellTokens.length > 0 && (
                        <div className="absolute inset-0 z-20 flex flex-wrap items-center justify-center gap-[1px] p-[1px] pointer-events-none">
                          {cellTokens.map((tok) => {
                            const isMine = me?.suspectId === tok.id;
                            const isCurrentTurnSus =
                              turnPlayer?.suspectId === tok.id && state.phase !== 'finished';
                            return (
                              <span
                                key={tok.id}
                                title={tok.name}
                                className={`rounded-full shadow-sm ${
                                  cellTokens.length > 1
                                    ? 'h-2.5 w-2.5 sm:h-3 sm:w-3'
                                    : 'h-3.5 w-3.5 sm:h-4.5 sm:w-4.5'
                                } ${
                                  isMine
                                    ? 'ring-2 ring-neutral-950 dark:ring-white'
                                    : isCurrentTurnSus
                                    ? 'ring-2 ring-amber-400'
                                    : 'ring-1 ring-black/40'
                                }`}
                                style={{ backgroundColor: tok.color }}
                              />
                            );
                          })}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-neutral-500 dark:text-neutral-400">
                {CLUEDO_SUSPECTS.map((s) => {
                  const owner = state.players.find((p) => p.suspectId === s.id);
                  return (
                    <span key={s.id} className="inline-flex items-center gap-1">
                      <span
                        className="h-2.5 w-2.5 rounded-full ring-1 ring-black/25"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className={owner?.seat === state.mySeat ? 'font-bold text-neutral-900 dark:text-white' : ''}>
                        {s.name}
                        {owner ? ` (${owner.name})` : ''}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Refutation / Action / Finished Controls */}
            {isRefutingForMe && state.pendingSuggestion && (
              <div className="rounded-2xl border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/35 p-3.5 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Te toca refutar en secreto
                </div>
                <p className="text-xs text-neutral-800 dark:text-neutral-200">
                  <span className="font-semibold">
                    {state.players.find((p) => p.seat === state.pendingSuggestion!.bySeat)?.name ||
                      'Un detective'}
                  </span>{' '}
                  sospecha de{' '}
                  <span className="font-semibold">
                    {getCluedoCardName(state.pendingSuggestion.suspect)}
                  </span>{' '}
                  con{' '}
                  <span className="font-semibold">
                    {getCluedoCardName(state.pendingSuggestion.weapon)}
                  </span>{' '}
                  en{' '}
                  <span className="font-semibold">
                    {getCluedoCardName(state.pendingSuggestion.room)}
                  </span>
                  . Elige 1 carta para mostrarle en secreto:
                </p>
                <div className="flex flex-wrap gap-2">
                  {state.refuteCandidateIds.map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => {
                        soundService.step();
                        online.sendAction({ type: 'cluedo:refute', cardId: cid });
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold hover:opacity-90 active:scale-[0.98]"
                    >
                      Mostrar: {getCluedoCardName(cid)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {state.phase === 'refuting' && !isRefutingForMe && state.pendingSuggestion && (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3 text-xs text-neutral-700 dark:text-neutral-300">
                Esperando a que{' '}
                <span className="font-bold text-neutral-950 dark:text-white">
                  {state.players.find((p) => p.seat === state.pendingSuggestion!.refuterSeat)?.name ||
                    'un detective'}
                </span>{' '}
                refute en secreto...
              </div>
            )}

            {state.phase === 'finished' && (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      Solución del sobre secreto
                    </div>
                    {state.solution && (
                      <div className="text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                        {getCluedoCardName(state.solution.suspect)} ·{' '}
                        {getCluedoCardName(state.solution.weapon)} ·{' '}
                        {getCluedoCardName(state.solution.room)}
                      </div>
                    )}
                  </div>
                  {state.winnerSeat === state.mySeat && (
                    <span className="font-mono-tabular px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                      +25 Xoin
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={state.myRematchVoted}
                  onClick={() => {
                    soundService.tap();
                    online.sendAction({ type: 'room:rematch' });
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-50"
                >
                  {state.myRematchVoted
                    ? `Voto enviado (${state.rematchVotes}/${state.players.length})`
                    : `Jugar revancha (${state.rematchVotes}/${state.players.length})`}
                </button>
              </div>
            )}

            {state.phase !== 'finished' && isMyTurn && me && !me.eliminated && (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#171717]/95 p-3 space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  {state.phase === 'roll' && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'cluedo:roll' });
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold hover:opacity-90 active:scale-[0.98]"
                    >
                      Tirar 2 dados
                    </button>
                  )}

                  {canUsePassage && passageTargetMeta && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.step();
                        online.sendAction({ type: 'cluedo:move', r: 0, c: 0, usePassage: true });
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 text-xs font-bold hover:brightness-95"
                    >
                      Pasadizo ⇄ {passageTargetMeta.name}
                    </button>
                  )}

                  {canEndTurn && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'cluedo:end_turn' });
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      Pasar turno
                    </button>
                  )}

                  {canAccuse && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setAccuseOpen((o) => !o);
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-50 dark:hover:bg-red-950/30 ml-auto"
                    >
                      {accuseOpen ? 'Cerrar acusación' : 'Acusación final'}
                    </button>
                  )}
                </div>

                {state.phase === 'move' && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    Toca una casilla de pasillo o una estancia iluminada en verde (hasta{' '}
                    <span className="font-mono-tabular font-bold">{state.stepsLeft}</span> pasos).
                  </p>
                )}

                {canSuggest && currentRoomMeta && (
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                    <div className="text-xs font-bold text-neutral-900 dark:text-white">
                      Sospechar en {currentRoomMeta.name}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                      <select
                        value={suggestSuspect}
                        onChange={(e) => setSuggestSuspect(e.target.value as CluedoSuspectId)}
                        aria-label="Sospechoso"
                        className="min-h-[44px] px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111] text-xs font-semibold"
                      >
                        {CLUEDO_SUSPECTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>

                      <select
                        value={suggestWeapon}
                        onChange={(e) => setSuggestWeapon(e.target.value as CluedoWeaponId)}
                        aria-label="Arma"
                        className="min-h-[44px] px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111] text-xs font-semibold"
                      >
                        {CLUEDO_WEAPONS.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          soundService.tap();
                          online.sendAction({
                            type: 'cluedo:suggest',
                            suspect: suggestSuspect,
                            weapon: suggestWeapon,
                          });
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold hover:opacity-90"
                      >
                        Sospechar
                      </button>
                    </div>
                  </div>
                )}

                {accuseOpen && canAccuse && (
                  <div className="pt-2 border-t border-red-200 dark:border-red-900/50 space-y-2">
                    <div className="text-xs font-bold text-red-700 dark:text-red-300">
                      Acusación final (si fallas quedas eliminado)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={accuseSuspect}
                        onChange={(e) => setAccuseSuspect(e.target.value as CluedoSuspectId)}
                        aria-label="Acusar sospechoso"
                        className="min-h-[44px] px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111] text-xs font-semibold"
                      >
                        {CLUEDO_SUSPECTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={accuseWeapon}
                        onChange={(e) => setAccuseWeapon(e.target.value as CluedoWeaponId)}
                        aria-label="Acusar arma"
                        className="min-h-[44px] px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111] text-xs font-semibold"
                      >
                        {CLUEDO_WEAPONS.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={accuseRoom}
                        onChange={(e) => setAccuseRoom(e.target.value as CluedoRoomId)}
                        aria-label="Acusar estancia"
                        className="min-h-[44px] px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111] text-xs font-semibold"
                      >
                        {CLUEDO_ROOMS.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setAccuseOpen(false);
                        online.sendAction({
                          type: 'cluedo:accuse',
                          suspect: accuseSuspect,
                          weapon: accuseWeapon,
                          room: accuseRoom,
                        });
                      }}
                      className="w-full min-h-[44px] rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 active:scale-[0.98]"
                    >
                      Confirmar acusación oficial
                    </button>
                  </div>
                )}
              </div>
            )}

            {me?.eliminated && state.phase !== 'finished' && (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-3 text-xs text-neutral-600 dark:text-neutral-300">
                Fallaste tu acusación y ya no puedes mover ni acusar, pero sigues en la mesa para refutar sospechas con tus cartas.
              </div>
            )}
          </div>

          {/* Right: Private Cards + Detective Notebook + Log */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#171717]/95 overflow-hidden">
            <div className="grid grid-cols-3 border-b border-neutral-200 dark:border-neutral-800 p-1 gap-1 bg-neutral-50 dark:bg-neutral-900/60">
              {(
                [
                  { id: 'clues', label: `Pistas (${state.myCards.length + state.mySecretClues.length})` },
                  { id: 'notebook', label: 'Libreta' },
                  { id: 'log', label: 'Registro' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setSideTab(t.id);
                  }}
                  className={`min-h-[40px] rounded-xl text-xs font-bold transition-colors ${
                    sideTab === t.id
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {sideTab === 'clues' && (
              <div className="p-3.5 space-y-3.5 max-h-[520px] overflow-y-auto native-scroll">
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Tus cartas secretas ({state.myCards.length})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {state.myCards.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 px-2.5 py-2"
                      >
                        <div className="text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                          {CATEGORY_LABELS[c.category]}
                        </div>
                        <div className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                          {c.name}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Pistas mostradas en secreto ({state.mySecretClues.length})
                  </div>
                  {state.mySecretClues.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Cuando entres en una estancia y hagas una sospecha, las cartas que te enseñen aparecerán solo aquí.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {state.mySecretClues.map((clue) => (
                        <div
                          key={clue.id}
                          className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-bold text-neutral-950 dark:text-white">
                              {clue.card.name}
                            </span>
                            <span className="text-neutral-500 dark:text-neutral-400">
                              {' '}
                              · de {clue.fromName}
                            </span>
                          </div>
                          <span className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                            R{clue.round}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {sideTab === 'notebook' && (
              <div className="p-3 space-y-3 max-h-[520px] overflow-y-auto native-scroll">
                <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                  <span>Toca para marcar: ? → ✕ → ✓</span>
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      setManualNotes({});
                    }}
                    className="underline underline-offset-2 hover:text-neutral-900 dark:hover:text-white"
                  >
                    Limpiar manuales
                  </button>
                </div>

                {(
                  [
                    { title: 'Sospechosos', items: CLUEDO_SUSPECTS },
                    { title: 'Armas', items: CLUEDO_WEAPONS },
                    { title: 'Estancias', items: CLUEDO_ROOMS },
                  ] as const
                ).map((group) => (
                  <div key={group.title} className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      {group.title}
                    </div>
                    <div className="divide-y divide-neutral-100 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
                      {group.items.map((item) => {
                        const mark = getNoteMark(item.id);
                        const locked = autoKnownIds.has(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={locked}
                            onClick={() => toggleNote(item.id)}
                            className={`w-full min-h-[38px] px-3 py-1.5 flex items-center justify-between text-xs text-left transition-colors ${
                              mark === 'ruled_out'
                                ? 'bg-neutral-50 dark:bg-neutral-900/50 text-neutral-400 dark:text-neutral-500 line-through'
                                : mark === 'suspect'
                                ? 'bg-amber-50 dark:bg-amber-950/35 text-amber-950 dark:text-amber-100 font-bold'
                                : 'bg-white dark:bg-[#171717] text-neutral-900 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-900/40'
                            }`}
                          >
                            <span className="truncate">{item.name}</span>
                            <span className="font-mono-tabular text-xs font-bold shrink-0 ml-2">
                              {mark === 'ruled_out' ? (locked ? '✕ (Tuya)' : '✕') : mark === 'suspect' ? '✓' : '?'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {sideTab === 'log' && (
              <div className="p-3.5 space-y-2 max-h-[520px] overflow-y-auto native-scroll">
                {state.log.map((entry, i) => (
                  <div
                    key={i}
                    className="text-xs text-neutral-700 dark:text-neutral-300 pb-2 border-b border-neutral-100 dark:border-neutral-800 last:border-none"
                  >
                    {entry}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
