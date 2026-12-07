import React, { useState } from 'react';
import type { OnlineGameId, RoomPublicPayload } from '../../server/types';
import { buildRoomWhatsAppHref, getRoomInviteUrl } from '../services/shareService';
import { soundService } from '../services/soundService';
import { ConnectionState } from '../services/onlineClient';
import { storageService } from '../services/storageService';
import { IconCheck, IconClose, IconCopy, IconUsers, IconWhatsApp } from './Icons';

interface OnlineRoomLobbyProps {
  gameId: OnlineGameId;
  gameName: string;
  subtitle?: string;
  connState: ConnectionState;
  room: RoomPublicPayload | null;
  errorMsg: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartRoom?: () => void;
  lobbyExtra?: React.ReactNode;
  requireName?: boolean;
  playerName?: string;
  onPlayerNameChange?: (name: string) => void;
}

const PARCHIS_SEAT_COLORS = [
  { label: 'Rojo', dotClass: 'bg-red-500' },
  { label: 'Verde', dotClass: 'bg-emerald-500' },
  { label: 'Amarillo', dotClass: 'bg-amber-400' },
  { label: 'Azul', dotClass: 'bg-sky-500' },
];

export const OnlineRoomLobby: React.FC<OnlineRoomLobbyProps> = ({
  gameId,
  gameName,
  subtitle = 'Sala temporal para 2 jugadores · Sin registro',
  connState,
  room,
  errorMsg,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartRoom,
  lobbyExtra,
  requireName = false,
  playerName: playerNameProp,
  onPlayerNameChange,
}) => {
  const [joinInput, setJoinInput] = useState('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [localName, setLocalName] = useState<string>(() => storageService.getPlayerName());
  const [nameError, setNameError] = useState<string | null>(null);

  const currentName = playerNameProp !== undefined ? playerNameProp : localName;
  const setNameValue = (val: string) => {
    setNameError(null);
    if (onPlayerNameChange) {
      onPlayerNameChange(val);
    } else {
      const saved = storageService.setPlayerName(val);
      setLocalName(saved || val);
    }
  };
  const [lobbyNameDraft, setLobbyNameDraft] = useState<string>(() => currentName);
  const cleanName = currentName.trim();

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!room) return;
    const text = kind === 'code' ? room.roomCode : getRoomInviteUrl(gameId, room.roomCode);
    try {
      await navigator.clipboard.writeText(text);
      soundService.step();
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      soundService.error();
    }
  };

  const snapshotPhase = (room?.snapshot.state as { phase?: string } | undefined)?.phase;
  const isMultiLobbyWaiting =
    Boolean(room) &&
    ((room!.maxPlayers > 2 && snapshotPhase === 'waiting') ||
      room!.playerCount < room!.minPlayers);

  if (room && isMultiLobbyWaiting) {
    const waHref = buildRoomWhatsAppHref(gameName, gameId, room.roomCode);
    const isParchis = room.gameId === 'parchis';
    const seatIndices = Array.from({ length: room.maxPlayers }, (_, i) => i);
    return (
      <div className="w-full h-full flex p-3 sm:p-6 overflow-y-auto native-scroll">
        <div className="w-full max-w-md m-auto rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {gameName} · Online ({room.playerCount}/{room.maxPlayers})
              </div>
              <h2 className="text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
                {room.maxPlayers > 2
                  ? room.playerCount < room.minPlayers
                    ? `Esperando jugadores (mín. ${room.minPlayers})`
                    : `Sala lista · Inicia o espera hasta ${room.maxPlayers}`
                  : 'Esperando al segundo jugador'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                onLeaveRoom();
              }}
              aria-label="Cerrar sala"
              className="h-10 w-10 rounded-xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4 text-center space-y-1.5">
            <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              Código de sala temporal
            </div>
            <div className="font-mono-tabular text-3xl sm:text-4xl font-extrabold tracking-[0.22em] text-neutral-950 dark:text-white select-all">
              {room.roomCode}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {subtitle}
            </p>
          </div>

          {room.maxPlayers > 2 && (
            <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto native-scroll pr-0.5">
              {seatIndices.map((idx) => {
                const occupied = Boolean(room.connectedSeats?.[idx]);
                const isMe = room.mySeat === idx;
                const seatColor = isParchis ? PARCHIS_SEAT_COLORS[idx] : null;
                const seatName = room.seatNames?.[idx];
                return (
                  <div
                    key={idx}
                    className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-1.5 ${
                      occupied
                        ? 'border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-950 dark:text-white font-semibold'
                        : 'border-dashed border-neutral-200 dark:border-neutral-800 text-neutral-400 dark:text-neutral-500'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {seatColor ? (
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seatColor.dotClass}`} />
                      ) : (
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            occupied ? 'bg-emerald-500' : 'bg-neutral-300 dark:bg-neutral-700'
                          }`}
                        />
                      )}
                      <span className="truncate">
                        {seatColor
                          ? `${seatName || `J${idx + 1}`} · ${seatColor.label}`
                          : seatName || `Jugador ${idx + 1}`}
                      </span>
                    </span>
                    <span className="text-[11px] shrink-0">
                      {isMe ? 'Tú' : occupied ? 'Listo' : 'Libre'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {requireName && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!lobbyNameDraft.trim()) return;
                soundService.step();
                setNameValue(lobbyNameDraft);
              }}
              className="flex items-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 p-2"
            >
              <input
                type="text"
                maxLength={18}
                value={lobbyNameDraft}
                onChange={(e) => setLobbyNameDraft(e.target.value)}
                placeholder="Tu nombre en la partida..."
                aria-label="Tu nombre en la partida"
                className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#111] border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={!lobbyNameDraft.trim()}
                className="min-h-[38px] px-3 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-40"
              >
                Guardar
              </button>
            </form>
          )}

          {lobbyExtra}

          {room.maxPlayers > 2 && room.playerCount >= room.minPlayers && (
            room.canStart && onStartRoom ? (
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  onStartRoom();
                }}
                className="w-full min-h-[46px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold hover:opacity-90 active:scale-[0.98]"
              >
                Iniciar partida ({room.playerCount}/{room.maxPlayers} jugadores)
              </button>
            ) : (
              <div className="rounded-xl bg-neutral-100 dark:bg-neutral-800/80 px-3 py-2 text-xs text-center text-neutral-700 dark:text-neutral-300">
                Esperando a que el anfitrión inicie la partida...
              </div>
            )
          )}

          {room.notice && (
            <div className="rounded-xl bg-neutral-100 dark:bg-neutral-800/80 px-3 py-2 text-xs text-neutral-700 dark:text-neutral-300">
              {room.notice}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopy('link')}
              className="min-h-[44px] px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1c1c1c] text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center justify-center gap-2 hover:bg-neutral-50 dark:hover:bg-neutral-800 active:scale-[0.98]"
            >
              {copiedType === 'link' ? (
                <>
                  <IconCheck className="w-4 h-4" />
                  Enlace copiado
                </>
              ) : (
                <>
                  <IconCopy className="w-4 h-4" />
                  Copiar enlace
                </>
              )}
            </button>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => soundService.tap()}
              className="min-h-[44px] px-3.5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98]"
            >
              <IconWhatsApp className="w-4 h-4" />
              Compartir WhatsApp
            </a>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-neutral-500 dark:text-neutral-400">
            <button
              type="button"
              onClick={() => void handleCopy('code')}
              className="underline underline-offset-2 hover:text-neutral-900 dark:hover:text-white"
            >
              {copiedType === 'code' ? 'Código copiado' : 'Copiar solo código'}
            </button>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                onLeaveRoom();
              }}
              className="hover:text-neutral-900 dark:hover:text-white"
            >
              Cancelar sala
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex p-3 sm:p-6 overflow-y-auto native-scroll">
      <div className="w-full max-w-md m-auto rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center shrink-0 text-neutral-900 dark:text-white">
            <IconUsers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-neutral-950 dark:text-white leading-tight">
              {gameName} Online
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={`online-name-${gameId}`}
            className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300"
          >
            <span>Tu nombre {requireName ? '(obligatorio)' : '(opcional)'}</span>
            {requireName && (
              <span className="text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
                Para Cupido y votaciones
              </span>
            )}
          </label>
          <input
            id={`online-name-${gameId}`}
            type="text"
            maxLength={18}
            value={currentName}
            onChange={(e) => {
              setNameValue(e.target.value);
              setLobbyNameDraft(e.target.value);
            }}
            placeholder="Ej. Ana, Carlos..."
            autoComplete="nickname"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#111111] border border-neutral-300 dark:border-neutral-700 text-sm font-semibold text-neutral-950 dark:text-white placeholder:font-normal placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
          />
        </div>

        <button
          type="button"
          disabled={connState === 'connecting'}
          onClick={() => {
            if (requireName && !cleanName) {
              soundService.error();
              setNameError('Escribe tu nombre antes de crear o unirte a la sala.');
              return;
            }
            soundService.tap();
            onCreateRoom();
          }}
          className="w-full min-h-[46px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold hover:opacity-90 disabled:opacity-50 active:scale-[0.98] transition-transform"
        >
          {connState === 'connecting' ? 'Conectando...' : 'Crear sala nueva'}
        </button>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
          <span className="text-[11px] font-medium text-neutral-400">o únete con código</span>
          <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (requireName && !cleanName) {
              soundService.error();
              setNameError('Escribe tu nombre antes de crear o unirte a la sala.');
              return;
            }
            soundService.tap();
            onJoinRoom(joinInput);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            placeholder="CÓDIGO (ej. K7M2P9)"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="flex-1 min-w-0 min-h-[46px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#111111] border border-neutral-300 dark:border-neutral-700 font-mono-tabular text-sm font-bold uppercase tracking-[0.18em] text-neutral-950 dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
          />
          <button
            type="submit"
            disabled={connState === 'connecting' || joinInput.trim().length < 4}
            className="min-h-[46px] px-4 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1c1c1c] text-xs font-semibold text-neutral-950 dark:text-white disabled:opacity-40 hover:bg-neutral-50 dark:hover:bg-neutral-800 active:scale-[0.98]"
          >
            Entrar
          </button>
        </form>

        {(nameError || errorMsg) && (
          <div className="rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800/80 px-3.5 py-2.5 text-xs font-medium text-neutral-900 dark:text-neutral-100">
            {nameError || errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};

interface OnlineRoomBarProps {
  gameId: OnlineGameId;
  gameName: string;
  room: RoomPublicPayload;
  onLeaveRoom: () => void;
}

export const OnlineRoomBar: React.FC<OnlineRoomBarProps> = ({
  gameId,
  gameName,
  room,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(getRoomInviteUrl(gameId, room.roomCode));
      soundService.step();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      soundService.error();
    }
  };

  const activeCount = room.connectedSeats?.filter(Boolean).length ?? room.playerCount;
  const timer = room.turnTimer ?? null;
  const timedSeat = timer?.turnSeat ?? null;
  const isMyTurnTimed = timedSeat !== null && timedSeat === room.mySeat;
  const timedSeatName =
    timedSeat !== null
      ? isMyTurnTimed
        ? 'Tu turno'
        : `Turno de ${room.seatNames?.[timedSeat] || `J${timedSeat + 1}`}`
      : '';
  const timedMissed = timedSeat !== null ? (timer?.missedTurns?.[timedSeat] ?? 0) : 0;
  const myMissed = timer?.missedTurns?.[room.mySeat] ?? 0;
  const timerPct =
    timer && timer.totalSec > 0
      ? Math.max(0, Math.min(100, (timer.remainingSec / timer.totalSec) * 100))
      : 0;
  const isCritical = Boolean(timer && timer.remainingSec <= 4);
  const isWarning = Boolean(timer && timer.remainingSec <= 8 && timer.remainingSec > 4);

  return (
    <div className="shrink-0 rounded-xl bg-white/85 dark:bg-[#171717]/85 border border-neutral-200 dark:border-neutral-800 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono-tabular font-bold text-neutral-950 dark:text-white shrink-0">
            {room.roomCode}
          </span>
          <span className="text-neutral-400" aria-hidden="true">·</span>
          <span className="font-medium text-neutral-700 dark:text-neutral-300 truncate">
            Tú: {room.seatNames?.[room.mySeat] || `J${room.mySeat + 1}`}
            {room.maxPlayers > 2 && ` (${activeCount}/${room.playerCount}J)`}
            {!room.opponentConnected && ' · Reconectando...'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void copyLink()}
            aria-label="Copiar enlace de sala"
            title="Copiar enlace"
            className="h-8 px-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 flex items-center gap-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            {copied ? <IconCheck className="w-3.5 h-3.5" /> : <IconCopy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copiado' : 'Enlace'}</span>
          </button>

          <a
            href={buildRoomWhatsAppHref(gameName, gameId, room.roomCode)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Compartir sala por WhatsApp"
            title="Compartir por WhatsApp"
            className="h-8 w-8 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 flex items-center justify-center hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <IconWhatsApp className="w-3.5 h-3.5" />
          </a>

          <button
            type="button"
            onClick={() => {
              soundService.tap();
              onLeaveRoom();
            }}
            className="h-8 px-2 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold hover:opacity-90"
          >
            Salir
          </button>
        </div>
      </div>

      {timer && timedSeat !== null && (
        <div className="border-t border-neutral-200/80 dark:border-neutral-800/80">
          <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`w-3.5 h-3.5 shrink-0 ${
                  isCritical
                    ? 'text-rose-600 dark:text-rose-400'
                    : isWarning
                    ? 'text-amber-600 dark:text-amber-400'
                    : isMyTurnTimed
                    ? 'text-neutral-900 dark:text-white'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <polyline points="12 7 12 12 15.5 14" />
              </svg>
              <span
                className={`truncate font-semibold ${
                  isCritical
                    ? 'text-rose-700 dark:text-rose-300'
                    : isWarning
                    ? 'text-amber-700 dark:text-amber-300'
                    : isMyTurnTimed
                    ? 'text-neutral-950 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {timedSeatName}
              </span>
              {timedMissed > 0 && (
                <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono-tabular font-bold uppercase tracking-wider bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                  {timedMissed}/{timer.maxMissed} sin jugar
                </span>
              )}
              {!isMyTurnTimed && myMissed > 0 && (
                <span className="hidden sm:inline shrink-0 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                  · Tienes {myMissed}/{timer.maxMissed} avisos
                </span>
              )}
            </div>

            <span
              className={`shrink-0 font-mono-tabular font-bold ${
                isCritical
                  ? 'text-rose-600 dark:text-rose-400'
                  : isWarning
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-neutral-900 dark:text-white'
              }`}
            >
              {timer.remainingSec}s
            </span>
          </div>

          <div className="h-[3px] w-full bg-neutral-200/80 dark:bg-neutral-800 overflow-hidden">
            <div
              className={`h-full transition-[width] duration-700 linear ${
                isCritical
                  ? 'bg-rose-500'
                  : isWarning
                  ? 'bg-amber-500'
                  : isMyTurnTimed
                  ? 'bg-neutral-900 dark:bg-white'
                  : 'bg-neutral-400 dark:bg-neutral-500'
              }`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
