import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PINTURILLO_WORDS } from '../../../server/partyGamesLogic';
import type { PinturilloPointDTO, PinturilloPublicState, PinturilloStrokeDTO } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type PinturilloMode = 'local' | 'online';

interface PinturilloGameProps {
  mode: PinturilloMode;
  isDark: boolean;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const PALETTE = ['#171717', '#ef4444', '#0284c7', '#10b981', '#f59e0b', '#7c3aed'];
const SIZES = [3, 6, 12];

export const PinturilloGame: React.FC<PinturilloGameProps> = ({
  mode,
  isDark,
  restartNonce,
  stats,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'pinturillo',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [brushColor, setBrushColor] = useState(PALETTE[0]);
  const [brushSize, setBrushSize] = useState(SIZES[1]);
  const [eraser, setEraser] = useState(false);
  const [guessInput, setGuessInput] = useState('');

  // Local practice/party state
  const [localStrokes, setLocalStrokes] = useState<PinturilloStrokeDTO[]>([]);
  const [localWord, setLocalWord] = useState(
    () => PINTURILLO_WORDS[Math.floor(Math.random() * PINTURILLO_WORDS.length)]
  );
  const [wordVisible, setWordVisible] = useState(true);
  const [localScore, setLocalScore] = useState(0);
  const [localTimeLeft, setLocalTimeLeft] = useState(75);
  const [localRunning, setLocalRunning] = useState(false);

  const activeStrokeRef = useRef<PinturilloStrokeDTO | null>(null);
  const recordedRef = useRef(false);

  const onlineState: PinturilloPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'pinturillo'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode === 'local') {
      setLocalStrokes([]);
      setLocalWord(PINTURILLO_WORDS[Math.floor(Math.random() * PINTURILLO_WORDS.length)]);
      setLocalTimeLeft(75);
      setLocalRunning(false);
    }
  }, [mode, restartNonce]);

  useEffect(() => {
    if (!localRunning || mode !== 'local') return;
    const id = window.setInterval(() => {
      setLocalTimeLeft((t) => {
        if (t <= 1) {
          setLocalRunning(false);
          soundService.error();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [localRunning, mode]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (2–8 jugadores)');
      else onMetaChange(`Ronda ${onlineState.round}/${onlineState.totalRounds} · ${onlineState.timeLeft}s`);
    } else {
      onMetaChange(`Local · ${localScore} pts · ${localTimeLeft}s`);
    }
  }, [localScore, localTimeLeft, mode, onMetaChange, onlineState]);

  // Save best score when online round finishes
  useEffect(() => {
    if (onlineState?.phase === 'finished' && online.room && !recordedRef.current) {
      recordedRef.current = true;
      const myScore = onlineState.players.find((p) => p.seat === online.room?.mySeat)?.score ?? 0;
      const iWon = onlineState.winnerSeat === online.room?.mySeat;
      if (iWon) {
        storageService.addXoin(25, 'Victoria Pinturillo Online');
      } else if (myScore > 0) {
        storageService.addXoin(10, 'Partida Pinturillo Online');
      }
      const next = storageService.updateStats((prev) => ({
        ...prev,
        pinturillo: {
          played: prev.pinturillo.played + 1,
          won: prev.pinturillo.won + (onlineState.winnerSeat === online.room?.mySeat ? 1 : 0),
          bestScore: Math.max(prev.pinturillo.bestScore, myScore),
        },
      }));
      onStatsChange(next);
    } else if (onlineState?.phase !== 'finished') {
      recordedRef.current = false;
    }
  }, [onStatsChange, online.room, onlineState]);

  const strokesToRender = mode === 'online' && onlineState ? onlineState.strokes : localStrokes;
  const canDraw =
    mode === 'local' ||
    (onlineState?.phase === 'drawing' && onlineState.drawerSeat === online.room?.mySeat);

  // Redraw canvas whenever strokes change or live drag updates
  const drawStrokesOnCanvas = useCallback(
    (list: PinturilloStrokeDTO[], liveStroke: PinturilloStrokeDTO | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = isDark ? '#141414' : '#ffffff';
      ctx.fillRect(0, 0, w, h);

      const all = liveStroke ? [...list, liveStroke] : list;
      for (const s of all) {
        if (s.points.length === 0) continue;
        ctx.strokeStyle =
          s.color === '__ERASER__' ? (isDark ? '#141414' : '#ffffff') : s.color === '#171717' && isDark ? '#f5f5f5' : s.color;
        ctx.lineWidth = s.size * (w / 480);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const first = s.points[0];
        ctx.moveTo(first.x * w, first.y * h);
        if (s.points.length === 1) {
          ctx.lineTo(first.x * w + 0.01, first.y * h + 0.01);
        } else {
          for (let i = 1; i < s.points.length; i++) {
            ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
          }
        }
        ctx.stroke();
      }
    },
    [isDark]
  );

  useEffect(() => {
    drawStrokesOnCanvas(strokesToRender, activeStrokeRef.current);
  }, [drawStrokesOnCanvas, strokesToRender]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): PinturilloPointDTO => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    activeStrokeRef.current = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      color: eraser ? '__ERASER__' : brushColor,
      size: eraser ? brushSize * 2 : brushSize,
      points: [pt],
    };
    drawStrokesOnCanvas(strokesToRender, activeStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || !activeStrokeRef.current) return;
    const pt = getNormPoint(e);
    const pts = activeStrokeRef.current.points;
    const last = pts[pts.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return;
    pts.push(pt);
    drawStrokesOnCanvas(strokesToRender, activeStrokeRef.current);
  };

  const finishStroke = () => {
    const finished = activeStrokeRef.current;
    if (!finished) return;
    activeStrokeRef.current = null;
    if (mode === 'online') {
      online.sendAction({ type: 'pinturillo:stroke', stroke: finished });
    } else {
      setLocalStrokes((prev) => [...prev, finished]);
    }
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
          gameId="pinturillo"
          gameName="Pinturillo"
          subtitle="Sala temporal para 2–8 jugadores · Sin registro"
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

    const isDrawer = onlineState.drawerSeat === online.room.mySeat;

    return (
      <div className="w-full h-full flex flex-col max-w-4xl mx-auto px-2.5 sm:px-6 pb-2 gap-2 overflow-y-auto native-scroll">
        <OnlineRoomBar
          gameId="pinturillo"
          gameName="Pinturillo"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        {/* Word / Timer Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-3 py-2 text-xs">
          <span className="font-bold text-neutral-950 dark:text-white shrink-0">
            Ronda {onlineState.round}/{onlineState.totalRounds}
          </span>
          <span className="font-mono-tabular text-sm sm:text-base font-extrabold tracking-[0.18em] text-neutral-950 dark:text-white truncate">
            {onlineState.secretWord || onlineState.maskedWord || onlineState.statusText}
          </span>
          <span className="font-mono-tabular font-bold px-2 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white shrink-0">
            {onlineState.timeLeft}s
          </span>
        </div>

        {/* Main Workspace: Canvas + Chat/Players */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2">
          {/* Canvas Column */}
          <div className="relative flex-1 min-h-[190px] sm:min-h-[240px] flex flex-col gap-1.5">
            <div className="relative flex-1 min-h-[175px] rounded-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden bg-white dark:bg-[#141414]">
              <canvas
                ref={canvasRef}
                width={640}
                height={420}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishStroke}
                onPointerCancel={finishStroke}
                className={`w-full h-full touch-none block ${canDraw ? 'cursor-crosshair' : 'cursor-default'}`}
              />

              {/* Drawer word choice overlay */}
              {onlineState.phase === 'choosing' && isDrawer && onlineState.wordChoices && (
                <div className="absolute inset-0 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#171717] p-4 text-center space-y-3 shadow-xl">
                    <div className="text-sm font-bold text-neutral-950 dark:text-white">
                      Elige una palabra para dibujar ({onlineState.timeLeft}s)
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {onlineState.wordChoices.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => {
                            soundService.tap();
                            online.sendAction({ type: 'pinturillo:pick_word', word: w });
                          }}
                          className="min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold tracking-wider hover:opacity-90"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {onlineState.phase === 'finished' && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#171717] p-5 text-center space-y-3 shadow-xl">
                    <div className="text-base font-extrabold text-neutral-950 dark:text-white">
                      ¡Fin de Pinturillo!
                    </div>
                    <div className="space-y-1 text-xs">
                      {[...onlineState.players]
                        .sort((a, b) => b.score - a.score)
                        .map((p, idx) => (
                          <div key={p.seat} className="flex justify-between px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800">
                            <span className="font-semibold">
                              #{idx + 1} Jugador {p.seat + 1}
                            </span>
                            <span className="font-mono-tabular font-bold">{p.score} pts</span>
                          </div>
                        ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'room:rematch' });
                      }}
                      className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                    >
                      {onlineState.myRematchVoted ? `Esperando (${onlineState.rematchVotes})` : 'Revancha'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Drawing Toolbar (visible to active drawer) */}
            {canDraw && (
              <div className="shrink-0 flex items-center justify-between gap-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-2.5 py-1.5 overflow-x-auto native-scroll">
                <div className="flex items-center gap-1.5 shrink-0">
                  {PALETTE.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => {
                        setEraser(false);
                        setBrushColor(col);
                      }}
                      aria-label={`Color ${col}`}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        !eraser && brushColor === col
                          ? 'scale-110 border-neutral-950 dark:border-white'
                          : 'border-neutral-300 dark:border-neutral-700'
                      }`}
                      style={{ backgroundColor: col === '#171717' && isDark ? '#f5f5f5' : col }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setBrushSize(sz)}
                      className={`h-8 w-8 rounded-lg text-[11px] font-bold border ${
                        brushSize === sz
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 border-transparent'
                          : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {sz === 3 ? 'S' : sz === 6 ? 'M' : 'L'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setEraser((v) => !v)}
                    className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border ${
                      eraser
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 border-transparent'
                        : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    Goma
                  </button>
                  <button
                    type="button"
                    onClick={() => online.sendAction({ type: 'pinturillo:undo' })}
                    className="h-8 px-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold"
                  >
                    Deshacer
                  </button>
                  <button
                    type="button"
                    onClick={() => online.sendAction({ type: 'pinturillo:clear' })}
                    className="h-8 px-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold"
                  >
                    Limpiar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Players & Guess Chat Sidebar */}
          <div className="shrink-0 lg:w-64 h-32 sm:h-40 lg:h-auto flex flex-col rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] overflow-hidden">
            <div className="shrink-0 px-2.5 py-1.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-1.5 overflow-x-auto native-scroll text-[11px]">
              {onlineState.players.map((p) => (
                <span
                  key={p.seat}
                  className={`px-2 py-0.5 rounded-lg font-semibold shrink-0 ${
                    p.seat === onlineState.drawerSeat
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                      : p.guessedThisTurn
                      ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  J{p.seat + 1}: {p.score}
                </span>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto native-scroll px-2.5 py-2 space-y-1 text-xs">
              {onlineState.chat.map((c) => (
                <div
                  key={c.id}
                  className={
                    c.correct
                      ? 'font-bold text-emerald-600 dark:text-emerald-400'
                      : c.system
                      ? 'font-semibold text-neutral-500 dark:text-neutral-400'
                      : 'text-neutral-800 dark:text-neutral-200'
                  }
                >
                  {c.seat !== null && <span className="font-bold">J{c.seat + 1}: </span>}
                  {c.text}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!guessInput.trim()) return;
                online.sendAction({ type: 'pinturillo:guess', text: guessInput });
                setGuessInput('');
              }}
              className="shrink-0 p-1.5 border-t border-neutral-100 dark:border-neutral-800 flex gap-1.5"
            >
              <input
                type="text"
                value={guessInput}
                onChange={(e) => setGuessInput(e.target.value)}
                disabled={isDrawer}
                placeholder={isDrawer ? 'Estás dibujando...' : 'Adivina la palabra...'}
                className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-xl bg-neutral-50 dark:bg-[#111] border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-950 dark:text-white disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isDrawer || !guessInput.trim()}
                className="min-h-[40px] px-3 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold disabled:opacity-40"
              >
                Enviar
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // LOCAL PARTY / PRACTICE MODE
  const nextLocalWord = (won: boolean) => {
    soundService.tap();
    if (won) {
      soundService.win();
      const nextScore = localScore + Math.max(10, localTimeLeft);
      setLocalScore(nextScore);
      const nextStats = storageService.updateStats((prev) => ({
        ...prev,
        pinturillo: {
          played: prev.pinturillo.played + 1,
          won: prev.pinturillo.won + 1,
          bestScore: Math.max(prev.pinturillo.bestScore, nextScore),
        },
      }));
      onStatsChange(nextStats);
    }
    setLocalStrokes([]);
    setLocalWord(PINTURILLO_WORDS[Math.floor(Math.random() * PINTURILLO_WORDS.length)]);
    setLocalTimeLeft(75);
    setLocalRunning(true);
    setWordVisible(true);
  };

  return (
    <div className="w-full h-full flex flex-col max-w-4xl mx-auto px-2.5 sm:px-6 pb-2 gap-2 overflow-y-auto native-scroll">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWordVisible((v) => !v)}
            className="min-h-[34px] px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 font-semibold"
          >
            {wordVisible ? `Palabra: ${localWord}` : 'Palabra oculta (tocar)'}
          </button>
        </div>
        <div className="flex items-center gap-2 font-mono-tabular font-bold">
          <span>{localScore} pts · Récord {stats.pinturillo.bestScore}</span>
          <span className="px-2 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800">
            {localTimeLeft}s
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-[200px] rounded-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden bg-white dark:bg-[#141414]">
        <canvas
          ref={canvasRef}
          width={640}
          height={420}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="w-full h-full touch-none cursor-crosshair block"
        />
      </div>

      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5">
          {PALETTE.map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => {
                setEraser(false);
                setBrushColor(col);
              }}
              className={`w-7 h-7 rounded-full border-2 ${
                !eraser && brushColor === col
                  ? 'scale-110 border-neutral-950 dark:border-white'
                  : 'border-neutral-300 dark:border-neutral-700'
              }`}
              style={{ backgroundColor: col === '#171717' && isDark ? '#f5f5f5' : col }}
            />
          ))}
          <button
            type="button"
            onClick={() => setEraser((v) => !v)}
            className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border ${
              eraser ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950' : 'border-neutral-200 dark:border-neutral-700'
            }`}
          >
            Goma
          </button>
          <button
            type="button"
            onClick={() => setLocalStrokes((prev) => prev.slice(0, -1))}
            className="h-8 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold"
          >
            Deshacer
          </button>
          <button
            type="button"
            onClick={() => setLocalStrokes([])}
            className="h-8 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold"
          >
            Limpiar
          </button>
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => nextLocalWord(false)}
            className="min-h-[38px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold"
          >
            Pasar palabra
          </button>
          <button
            type="button"
            onClick={() => nextLocalWord(true)}
            className="min-h-[38px] px-3.5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
          >
            ¡Acertada!
          </button>
        </div>
      </div>
    </div>
  );
};
