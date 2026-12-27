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
        <div className="w-full max-w-md land:max-w-lg m-auto rounded-[28px] border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-5 land:p-3.5 sm:p-6 shadow-sm space-y-4 land:space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                {gameName} · Online ({room.playerCount}/{room.maxPlayers})
              </div>
              <h2 className="text-lg font-bold text-[var(--md-on-surface)] mt-0.5">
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
              className="md-transition h-10 w-10 rounded-full border border-[var(--md-outline-variant)]/50 flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-[24px] bg-[var(--md-tertiary-container)]/55 border border-[var(--md-tertiary)]/25 p-4 text-center space-y-1.5">
            <div className="text-[11px] font-medium text-[var(--md-on-tertiary-container)]/80">
              Código de sala temporal
            </div>
            <div className="font-mono-tabular tabular-nums text-3xl sm:text-4xl font-extrabold tracking-[0.22em] text-[var(--md-on-tertiary-container)] select-all">
              {room.roomCode}
            </div>
            <p className="text-xs text-[var(--md-on-tertiary-container)]/80">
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
                    className={`px-3 py-2 rounded-2xl border text-xs flex items-center justify-between gap-1.5 ${
                      occupied
                        ? 'border-[var(--md-outline-variant)]/60 bg-[var(--md-surface-container)] text-[var(--md-on-surface)] font-semibold'
                        : 'border-dashed border-[var(--md-outline-variant)]/45 text-[var(--md-on-surface-variant)]/75'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {seatColor ? (
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seatColor.dotClass}`} />
                      ) : (
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            occupied ? 'bg-[var(--md-success)]' : 'bg-[var(--md-outline-variant)]'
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
              className="flex items-center gap-2 rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container)] p-2"
            >
              <input
                type="text"
                maxLength={18}
                value={lobbyNameDraft}
                onChange={(e) => setLobbyNameDraft(e.target.value)}
                placeholder="Tu nombre en la partida..."
                aria-label="Tu nombre en la partida"
                className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-full bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/60 text-xs font-semibold text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
              />
              <button
                type="submit"
                disabled={!lobbyNameDraft.trim()}
                className="md-transition min-h-[40px] px-4 rounded-full bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-xs font-bold disabled:opacity-40"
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
                className="md-transition w-full min-h-[46px] rounded-full bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-sm font-semibold hover:opacity-92 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
              >
                Iniciar partida ({room.playerCount}/{room.maxPlayers} jugadores)
              </button>
            ) : (
              <div className="rounded-2xl bg-[var(--md-surface-container-high)] px-3.5 py-2.5 text-xs text-center text-[var(--md-on-surface-variant)]">
                Esperando a que el anfitrión inicie la partida...
              </div>
            )
          )}

          {room.notice && (
            <div className="rounded-2xl bg-[var(--md-surface-container-high)] px-3.5 py-2 text-xs text-[var(--md-on-surface-variant)]">
              {room.notice}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopy('link')}
              className="md-transition min-h-[44px] px-3.5 rounded-full border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container)] text-xs font-semibold text-[var(--md-on-surface)] flex items-center justify-center gap-2 hover:bg-[var(--md-surface-container-high)] active:scale-[0.98]"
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
              className="md-transition min-h-[44px] px-3.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-92 active:scale-[0.98]"
            >
              <IconWhatsApp className="w-4 h-4" />
              Compartir WhatsApp
            </a>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-[var(--md-on-surface-variant)]">
            <button
              type="button"
              onClick={() => void handleCopy('code')}
              className="underline underline-offset-2 hover:text-[var(--md-on-surface)]"
            >
              {copiedType === 'code' ? 'Código copiado' : 'Copiar solo código'}
            </button>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                onLeaveRoom();
              }}
              className="hover:text-[var(--md-on-surface)]"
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
      <div className="w-full max-w-md land:max-w-lg m-auto rounded-[28px] border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-5 land:p-3.5 sm:p-6 shadow-sm space-y-4 land:space-y-2.5">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-[var(--md-tertiary-container)] flex items-center justify-center shrink-0 text-[var(--md-on-tertiary-container)]">
            <IconUsers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--md-on-surface)] leading-tight">
              {gameName} Online
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={`online-name-${gameId}`}
            className="flex items-center justify-between text-xs font-semibold text-[var(--md-on-surface-variant)]"
          >
            <span>Tu nombre {requireName ? '(obligatorio)' : '(opcional)'}</span>
            {requireName && (
              <span className="text-[11px] font-normal">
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
            className="w-full min-h-[44px] px-4 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/60 text-sm font-semibold text-[var(--md-on-surface)] placeholder:font-normal placeholder:text-[var(--md-on-surface-variant)]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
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
          className="md-transition w-full min-h-[46px] rounded-full bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-sm font-semibold hover:opacity-92 disabled:opacity-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
        >
          {connState === 'connecting' ? 'Conectando...' : 'Crear sala nueva'}
        </button>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-[var(--md-outline-variant)]/45" />
          <span className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">o únete con código</span>
          <div className="h-px flex-1 bg-[var(--md-outline-variant)]/45" />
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
            className="flex-1 min-w-0 min-h-[46px] px-4 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/60 font-mono-tabular tabular-nums text-sm font-bold uppercase tracking-[0.18em] text-[var(--md-on-surface)] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-[var(--md-on-surface-variant)]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          />
          <button
            type="submit"
            disabled={connState === 'connecting' || joinInput.trim().length < 4}
            className="md-transition min-h-[46px] px-5 rounded-full border border-[var(--md-outline-variant)]/70 bg-[var(--md-surface-container)] text-xs font-semibold text-[var(--md-on-surface)] disabled:opacity-40 hover:bg-[var(--md-surface-container-high)] active:scale-[0.98]"
          >
            Entrar
          </button>
        </form>

        {(nameError || errorMsg) && (
          <div className="rounded-2xl border border-[var(--md-error)]/30 bg-[var(--md-error-container)] px-3.5 py-2.5 text-xs font-medium text-[var(--md-on-error-container)]">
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
    <div className="shrink-0 rounded-2xl bg-[var(--md-surface-container-low)]/95 border border-[var(--md-outline-variant)]/45 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono-tabular tabular-nums font-bold text-[var(--md-on-surface)] shrink-0">
            {room.roomCode}
          </span>
          <span className="text-[var(--md-outline)]" aria-hidden="true">·</span>
          <span className="font-medium text-[var(--md-on-surface-variant)] truncate">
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
            className="md-transition h-8 px-2.5 rounded-full border border-[var(--md-outline-variant)]/55 text-[11px] font-semibold text-[var(--md-on-surface)] flex items-center gap-1 hover:bg-[var(--md-surface-container-high)]"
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
            className="md-transition h-8 w-8 rounded-full border border-[var(--md-outline-variant)]/55 text-[var(--md-on-surface)] flex items-center justify-center hover:bg-[var(--md-surface-container-high)]"
          >
            <IconWhatsApp className="w-3.5 h-3.5" />
          </a>

          <button
            type="button"
            onClick={() => {
              soundService.tap();
              onLeaveRoom();
            }}
            className="md-transition h-8 px-3 rounded-full bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-[11px] font-semibold hover:opacity-90"
          >
            Salir
          </button>
        </div>
      </div>

      {timer && timedSeat !== null && (
        <div className="border-t border-[var(--md-outline-variant)]/35">
          <div className="flex items-center justify-between gap-2 px-3 py-1 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`w-3.5 h-3.5 shrink-0 ${
                  isCritical
                    ? 'text-[var(--md-error)]'
                    : isWarning
                    ? 'text-[var(--md-warning)]'
                    : isMyTurnTimed
                    ? 'text-[var(--md-tertiary)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <polyline points="12 7 12 12 15.5 14" />
              </svg>
              <span
                className={`truncate font-semibold ${
                  isCritical
                    ? 'text-[var(--md-error)]'
                    : isWarning
                    ? 'text-[var(--md-warning)]'
                    : isMyTurnTimed
                    ? 'text-[var(--md-on-surface)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {timedSeatName}
              </span>
              {timedMissed > 0 && (
                <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-mono-tabular tabular-nums font-bold uppercase tracking-wider bg-[var(--md-warning-container)] text-[var(--md-on-warning-container)]">
                  {timedMissed}/{timer.maxMissed} sin jugar
                </span>
              )}
              {!isMyTurnTimed && myMissed > 0 && (
                <span className="hidden sm:inline shrink-0 text-[10px] font-medium text-[var(--md-warning)]">
                  · Tienes {myMissed}/{timer.maxMissed} avisos
                </span>
              )}
            </div>

            <span
              className={`shrink-0 font-mono-tabular tabular-nums font-bold ${
                isCritical
                  ? 'text-[var(--md-error)]'
                  : isWarning
                  ? 'text-[var(--md-warning)]'
                  : 'text-[var(--md-on-surface)]'
              }`}
            >
              {timer.remainingSec}s
            </span>
          </div>

          <div className="h-[3px] w-full bg-[var(--md-surface-container-highest)] overflow-hidden">
            <div
              className={`h-full transition-[width] duration-700 linear ${
                isCritical
                  ? 'bg-[var(--md-error)]'
                  : isWarning
                  ? 'bg-[var(--md-warning)]'
                  : isMyTurnTimed
                  ? 'bg-[var(--md-tertiary)]'
                  : 'bg-[var(--md-outline)]'
              }`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
