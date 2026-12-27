import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ClientToServerMessage,
  OnlineGameId,
  RoomPublicPayload,
  ServerToClientMessage,
} from '../../server/types';
import { storageService } from './storageService';

const CLIENT_ID_KEY = 'xiviot_online_client_id';
const MAX_RECONNECT_ATTEMPTS = 10;

export function getSessionClientId(): string {
  if (typeof window === 'undefined') return 'ssr-client';
  try {
    let id = window.sessionStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function buildWsUrl(): string {
  if (typeof window === 'undefined') return 'ws://localhost:3000/ws';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error';

export interface UseOnlineRoomOptions {
  gameId: OnlineGameId;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
  onWordChainError?: (message: string) => void;
  onGameError?: (message: string) => void;
}

export function useOnlineRoom({
  gameId,
  initialRoomCode,
  onInitialRoomConsumed,
  onWordChainError,
  onGameError,
}: UseOnlineRoomOptions) {
  const [connState, setConnState] = useState<ConnectionState>('idle');
  const [room, setRoom] = useState<RoomPublicPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [playerName, setPlayerNameState] = useState<string>(() => storageService.getPlayerName());

  const wsRef = useRef<WebSocket | null>(null);
  const pendingQueueRef = useRef<ClientToServerMessage[]>([]);
  const deferredActionsRef = useRef<ClientToServerMessage[]>([]);
  const manualCloseRef = useRef<boolean>(false);
  const activeRoomRef = useRef<{ roomCode: string; gameId: OnlineGameId } | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);

  const wordChainErrRef = useRef(onWordChainError);
  const gameErrRef = useRef(onGameError);
  const onConsumedRef = useRef(onInitialRoomConsumed);
  const autoJoinedCodeRef = useRef<string | null>(null);
  const clientIdRef = useRef<string>(getSessionClientId());
  const playerNameRef = useRef<string>(playerName);
  playerNameRef.current = playerName;

  useEffect(() => {
    wordChainErrRef.current = onWordChainError;
  }, [onWordChainError]);

  useEffect(() => {
    gameErrRef.current = onGameError;
  }, [onGameError]);

  useEffect(() => {
    onConsumedRef.current = onInitialRoomConsumed;
  }, [onInitialRoomConsumed]);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const closeSocket = useCallback(
    (sendLeave: boolean) => {
      manualCloseRef.current = true;
      clearReconnectTimer();
      reconnectAttemptRef.current = 0;
      if (sendLeave) {
        activeRoomRef.current = null;
        deferredActionsRef.current = [];
      }
      const ws = wsRef.current;
      if (!ws) return;
      wsRef.current = null;
      pendingQueueRef.current = [];
      if (sendLeave && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'room:leave' } satisfies ClientToServerMessage));
        } catch {
          // ignore
        }
      }
      try {
        ws.close();
      } catch {
        // ignore
      }
    },
    [clearReconnectTimer]
  );

  const ensureSocketAndSendRef = useRef<(msg: ClientToServerMessage) => void>(() => {});

  const scheduleReconnect = useCallback(() => {
    if (manualCloseRef.current || !activeRoomRef.current) return;
    if (reconnectAttemptRef.current >= MAX_RECONNECT_ATTEMPTS) {
      setConnState('error');
      setErrorMsg('Se perdió la conexión con la sala. Vuelve a entrar con el código.');
      return;
    }
    clearReconnectTimer();
    const attempt = reconnectAttemptRef.current;
    reconnectAttemptRef.current += 1;
    const delay = Math.min(5000, 600 * Math.pow(1.6, attempt));
    setConnState('connecting');
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      const target = activeRoomRef.current;
      if (manualCloseRef.current || !target) return;
      ensureSocketAndSendRef.current({
        type: 'room:join',
        gameId: target.gameId,
        roomCode: target.roomCode,
        clientId: clientIdRef.current,
        playerName: playerNameRef.current || storageService.getPlayerName(),
      });
    }, delay);
  }, [clearReconnectTimer]);

  const ensureSocketAndSend = useCallback(
    (msg: ClientToServerMessage) => {
      manualCloseRef.current = false;
      clearReconnectTimer();
      setErrorMsg(null);
      setActionError(null);
      const current = wsRef.current;
      if (current && current.readyState === WebSocket.OPEN) {
        current.send(JSON.stringify(msg));
        return;
      }

      pendingQueueRef.current.push(msg);

      if (current && current.readyState === WebSocket.CONNECTING) {
        return;
      }

      setConnState('connecting');
      const ws = new WebSocket(buildWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        reconnectAttemptRef.current = 0;
        setConnState('connected');
        const queued = pendingQueueRef.current;
        pendingQueueRef.current = [];
        for (const item of queued) {
          ws.send(JSON.stringify(item));
        }
      };

      ws.onmessage = (evt) => {
        if (wsRef.current !== ws) return;
        try {
          const parsed = JSON.parse(String(evt.data)) as ServerToClientMessage;
          if (parsed.type === 'room:state') {
            activeRoomRef.current = {
              roomCode: parsed.payload.roomCode,
              gameId: parsed.payload.gameId,
            };
            reconnectAttemptRef.current = 0;
            setRoom(parsed.payload);
            setConnState('connected');
            setErrorMsg(null);
            setActionError(null);

            // Flush any queued non-realtime action after state sync on reconnect
            if (deferredActionsRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
              const deferred = deferredActionsRef.current;
              deferredActionsRef.current = [];
              for (const action of deferred) {
                ws.send(JSON.stringify(action));
              }
            }
          } else if (parsed.type === 'room:error') {
            if (
              parsed.code === 'NOT_FOUND' ||
              parsed.code === 'WRONG_GAME' ||
              (parsed.code === 'FULL' && !activeRoomRef.current)
            ) {
              activeRoomRef.current = null;
              deferredActionsRef.current = [];
              clearReconnectTimer();
            }
            setErrorMsg(parsed.message);
          } else if (parsed.type === 'room:left') {
            activeRoomRef.current = null;
            deferredActionsRef.current = [];
            clearReconnectTimer();
            setRoom(null);
            setActionError(null);
          } else if (parsed.type === 'wordchain:error') {
            wordChainErrRef.current?.(parsed.message);
          } else if (parsed.type === 'game:error') {
            setActionError(parsed.message);
            gameErrRef.current?.(parsed.message);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        if (activeRoomRef.current && !manualCloseRef.current) {
          setConnState('connecting');
        } else {
          setConnState('error');
          setErrorMsg('No se pudo conectar con el servidor de salas online.');
        }
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;
        pendingQueueRef.current = [];
        if (!manualCloseRef.current && activeRoomRef.current) {
          scheduleReconnect();
        } else {
          setConnState((prev) => (prev === 'error' ? 'error' : 'idle'));
        }
      };
    },
    [clearReconnectTimer, scheduleReconnect]
  );

  ensureSocketAndSendRef.current = ensureSocketAndSend;

  // Immediate reconnect on mobile foreground / network return
  useEffect(() => {
    const tryImmediateReconnect = () => {
      if (manualCloseRef.current || !activeRoomRef.current) return;
      const ws = wsRef.current;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        return;
      }
      reconnectAttemptRef.current = 0;
      clearReconnectTimer();
      const target = activeRoomRef.current;
      ensureSocketAndSendRef.current({
        type: 'room:join',
        gameId: target.gameId,
        roomCode: target.roomCode,
        clientId: clientIdRef.current,
        playerName: playerNameRef.current || storageService.getPlayerName(),
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        tryImmediateReconnect();
      }
    };
    window.addEventListener('online', tryImmediateReconnect);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', tryImmediateReconnect);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [clearReconnectTimer]);

  const createRoom = useCallback(() => {
    ensureSocketAndSend({
      type: 'room:create',
      gameId,
      clientId: clientIdRef.current,
      playerName: playerNameRef.current || storageService.getPlayerName(),
    });
  }, [ensureSocketAndSend, gameId]);

  const joinRoom = useCallback(
    (code: string) => {
      const clean = code.trim().toUpperCase();
      if (clean.length < 4) {
        setErrorMsg('Introduce un código de sala válido.');
        return;
      }
      ensureSocketAndSend({
        type: 'room:join',
        gameId,
        roomCode: clean,
        clientId: clientIdRef.current,
        playerName: playerNameRef.current || storageService.getPlayerName(),
      });
    },
    [ensureSocketAndSend, gameId]
  );

  const updatePlayerName = useCallback((rawName: string) => {
    const clean = storageService.setPlayerName(rawName);
    setPlayerNameState(clean);
    playerNameRef.current = clean;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && clean) {
      ws.send(JSON.stringify({ type: 'room:set_name', playerName: clean } satisfies ClientToServerMessage));
    }
  }, []);

  const leaveRoom = useCallback(() => {
    closeSocket(true);
    setRoom(null);
    setErrorMsg(null);
    setActionError(null);
    setConnState('idle');
  }, [closeSocket]);

  const sendAction = useCallback(
    (msg: ClientToServerMessage) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
        return;
      }
      // Queue non-high-frequency turn actions during transient reconnect
      if (activeRoomRef.current && !manualCloseRef.current && msg.type !== 'pong:paddle') {
        if (deferredActionsRef.current.length < 4) {
          deferredActionsRef.current.push(msg);
        }
        if (!ws || ws.readyState === WebSocket.CLOSED) {
          scheduleReconnect();
        }
      }
    },
    [scheduleReconnect]
  );

  const startRoom = useCallback(() => {
    sendAction({ type: 'room:start' });
  }, [sendAction]);

  const clearError = useCallback(() => {
    setErrorMsg(null);
  }, []);

  const clearActionError = useCallback(() => {
    setActionError(null);
  }, []);

  useEffect(() => {
    const clean = initialRoomCode?.trim().toUpperCase();
    if (clean && autoJoinedCodeRef.current !== clean) {
      autoJoinedCodeRef.current = clean;
      joinRoom(clean);
      onConsumedRef.current?.();
    }
  }, [initialRoomCode, joinRoom]);

  useEffect(() => {
    return () => {
      closeSocket(true);
    };
  }, [closeSocket]);

  return useMemo(
    () => ({
      connState,
      room,
      errorMsg,
      actionError,
      playerName,
      updatePlayerName,
      clearError,
      clearActionError,
      createRoom,
      joinRoom,
      leaveRoom,
      startRoom,
      sendAction,
    }),
    [
      connState,
      room,
      errorMsg,
      actionError,
      playerName,
      updatePlayerName,
      clearError,
      clearActionError,
      createRoom,
      joinRoom,
      leaveRoom,
      startRoom,
      sendAction,
    ]
  );
}
