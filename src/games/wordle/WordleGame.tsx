import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DictionaryData, dictionaryService } from '../../services/dictionaryService';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { getLocalDateKey } from '../../components/SidebarContent';
import { buildWhatsAppHref, getPublicAppUrl } from '../../services/shareService';
import { IconBackspace, IconCheck, IconShare, IconTrophy, IconWhatsApp } from '../../components/Icons';
import { useContainerSize } from '../../hooks/useContainerSize';

export type WordleMode = 'daily' | 'unlimited';
export type WordleLength = 4 | 5 | 6 | 7 | 8;
type LetterState = 'correct' | 'present' | 'absent' | 'empty' | 'tbd';

interface WordleSavedState {
  dateKey?: string;
  target: string;
  guesses: string[];
  status: 'playing' | 'won' | 'lost';
}

interface WordleGameProps {
  dictionary: DictionaryData | null;
  mode: WordleMode;
  length: WordleLength;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

const MAX_ATTEMPTS = 6;

function evaluateGuess(guess: string, target: string): LetterState[] {
  const len = target.length;
  const result: LetterState[] = Array(len).fill('absent');
  const remaining: Record<string, number> = {};

  for (let i = 0; i < len; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      const ch = target[i];
      remaining[ch] = (remaining[ch] || 0) + 1;
    }
  }

  for (let i = 0; i < len; i++) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] && remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch] -= 1;
    }
  }
  return result;
}

export const WordleGame: React.FC<WordleGameProps> = ({
  dictionary,
  mode,
  length,
  restartNonce,
  stats,
  onStatsChange,
  onMetaChange,
}) => {
  const [target, setTarget] = useState('');
  const [guesses, setGuesses] = useState<string[]>([]);
  const [currentGuess, setCurrentGuess] = useState('');
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [message, setMessage] = useState<string | null>(null);
  const [shakeRow, setShakeRow] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [countdown, setCountdown] = useState('00:00:00');
  const gridBoxRef = useRef<HTMLDivElement>(null);
  const gridBoxSize = useContainerSize(gridBoxRef);

  const today = getLocalDateKey();
  const stateKey = mode === 'daily' ? `wordle_daily_${length}` : `wordle_unlim_${length}`;

  const pool = useMemo(() => {
    if (!dictionary) return [];
    return dictionary.byLength.get(length) || [];
  }, [dictionary, length]);

  const validSet = useMemo(() => {
    if (!dictionary) return new Set<string>();
    return dictionary.setByLength.get(length) || new Set<string>();
  }, [dictionary, length]);

  const showToast = useCallback((msg: string) => {
    setMessage(msg);
    window.setTimeout(() => {
      setMessage((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // Init or load state when mode/length/dictionary changes
  useEffect(() => {
    if (!dictionary || pool.length === 0) return;
    const saved = storageService.loadGameState<WordleSavedState>(stateKey);

    if (mode === 'daily') {
      const dailyTarget = dictionaryService.getDailyWord(pool, today, length);
      if (saved && saved.dateKey === today && saved.target === dailyTarget) {
        setTarget(saved.target);
        setGuesses(saved.guesses);
        setStatus(saved.status);
      } else {
        const fresh: WordleSavedState = {
          dateKey: today,
          target: dailyTarget,
          guesses: [],
          status: 'playing',
        };
        storageService.saveGameState(stateKey, fresh);
        setTarget(dailyTarget);
        setGuesses([]);
        setStatus('playing');
      }
      setCurrentGuess('');
    } else {
      if (saved && saved.target && saved.target.length === length && validSet.has(saved.target)) {
        setTarget(saved.target);
        setGuesses(saved.guesses);
        setStatus(saved.status);
      } else {
        const rand = pool[Math.floor(Math.random() * pool.length)];
        const fresh: WordleSavedState = { target: rand, guesses: [], status: 'playing' };
        storageService.saveGameState(stateKey, fresh);
        setTarget(rand);
        setGuesses([]);
        setStatus('playing');
      }
      setCurrentGuess('');
    }
  }, [dictionary, pool, validSet, mode, length, stateKey, today]);

  // Restart handler (only starts new random game in unlimited mode; in daily shows toast if finished)
  const startNewUnlimited = useCallback(() => {
    if (pool.length === 0) return;
    if (mode === 'daily') {
      showToast('El reto diario se renueva cada medianoche');
      return;
    }
    let rand = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && rand === target) {
      rand = pool[(pool.indexOf(target) + 1) % pool.length];
    }
    const fresh: WordleSavedState = { target: rand, guesses: [], status: 'playing' };
    storageService.saveGameState(stateKey, fresh);
    setTarget(rand);
    setGuesses([]);
    setCurrentGuess('');
    setStatus('playing');
    soundService.tap();
  }, [pool, mode, target, stateKey, showToast]);

  useEffect(() => {
    if (restartNonce > 0) {
      startNewUnlimited();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restartNonce]);

  // Countdown for daily mode
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const diff = Math.max(0, Math.floor((tomorrow.getTime() - now.getTime()) / 1000));
      const h = String(Math.floor(diff / 3600)).padStart(2, '0');
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
      const s = String(diff % 60).padStart(2, '0');
      setCountdown(`${h}:${m}:${s}`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Update mobile sheet meta
  useEffect(() => {
    const st = stats.wordle[length];
    onMetaChange(`${guesses.length}/${MAX_ATTEMPTS} · Racha ${st?.currentStreak ?? 0}`);
  }, [guesses.length, length, stats.wordle, onMetaChange]);

  const submitGuess = useCallback(() => {
    if (status !== 'playing' || !target) return;
    if (currentGuess.length < length) {
      setShakeRow(true);
      setTimeout(() => setShakeRow(false), 300);
      soundService.error();
      showToast(`Faltan ${length - currentGuess.length} letras`);
      return;
    }
    if (!validSet.has(currentGuess)) {
      setShakeRow(true);
      setTimeout(() => setShakeRow(false), 300);
      soundService.error();
      showToast('Palabra no encontrada en el diccionario');
      return;
    }

    const nextGuesses = [...guesses, currentGuess];
    const isWon = currentGuess === target;
    const isLost = !isWon && nextGuesses.length >= MAX_ATTEMPTS;
    const nextStatus: 'playing' | 'won' | 'lost' = isWon ? 'won' : isLost ? 'lost' : 'playing';

    setGuesses(nextGuesses);
    setCurrentGuess('');
    setStatus(nextStatus);

    const savedObj: WordleSavedState = {
      ...(mode === 'daily' ? { dateKey: today } : {}),
      target,
      guesses: nextGuesses,
      status: nextStatus,
    };
    storageService.saveGameState(stateKey, savedObj);

    if (isWon || isLost) {
      if (isWon) {
        soundService.win();
        storageService.addXoin(
          mode === 'daily' ? 25 : 20,
          mode === 'daily' ? 'Wordle diario resuelto' : 'Wordle resuelto'
        );
      } else soundService.error();

      const updated = storageService.updateStats((prev) => {
        const cur = prev.wordle[length] || {
          played: 0,
          won: 0,
          currentStreak: 0,
          maxStreak: 0,
          distribution: [0, 0, 0, 0, 0, 0],
        };
        const nextDist = [...cur.distribution];
        if (isWon) {
          nextDist[nextGuesses.length - 1] = (nextDist[nextGuesses.length - 1] || 0) + 1;
        }
        const nextStreak = isWon ? cur.currentStreak + 1 : 0;
        return {
          ...prev,
          wordle: {
            ...prev.wordle,
            [length]: {
              played: cur.played + 1,
              won: cur.won + (isWon ? 1 : 0),
              currentStreak: nextStreak,
              maxStreak: Math.max(cur.maxStreak, nextStreak),
              distribution: nextDist,
              ...(mode === 'daily' ? { lastDailyDate: today, lastDailyWon: isWon } : {}),
            },
          },
        };
      });
      onStatsChange(updated);
      if (isLost) {
        showToast(`La palabra era ${target}`);
      } else {
        showToast('¡Exacto!');
      }
    } else {
      soundService.step();
    }
  }, [
    status,
    target,
    currentGuess,
    length,
    validSet,
    guesses,
    mode,
    today,
    stateKey,
    showToast,
    onStatsChange,
  ]);

  const handleKey = useCallback(
    (key: string) => {
      if (status !== 'playing') return;
      if (key === 'ENTER') {
        submitGuess();
        return;
      }
      if (key === 'BACKSPACE') {
        if (currentGuess.length > 0) {
          soundService.tap();
          setCurrentGuess((prev) => prev.slice(0, -1));
        }
        return;
      }
      const norm = dictionaryService.normalizeWord(key, dictionary?.preserveEnie ?? true);
      if (/^[A-ZÑ]$/.test(norm) && currentGuess.length < length) {
        soundService.tap();
        setCurrentGuess((prev) => prev + norm);
      }
    },
    [status, submitGuess, currentGuess.length, dictionary?.preserveEnie, length]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleKey('ENTER');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKey('BACKSPACE');
      } else if (/^[a-zA-ZñÑáéíóúÁÉÍÓÚüÜ]$/.test(e.key)) {
        handleKey(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKey]);

  const keyStatuses = useMemo(() => {
    const map: Record<string, LetterState> = {};
    const priority: Record<LetterState, number> = {
      correct: 3,
      present: 2,
      absent: 1,
      tbd: 0,
      empty: 0,
    };
    for (const guess of guesses) {
      const evals = evaluateGuess(guess, target);
      for (let i = 0; i < guess.length; i++) {
        const ch = guess[i];
        const st = evals[i];
        if (!map[ch] || priority[st] > priority[map[ch]]) {
          map[ch] = st;
        }
      }
    }
    return map;
  }, [guesses, target]);

  const keyboardRows = useMemo(() => {
    const row2 = dictionary?.preserveEnie
      ? ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ']
      : ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
    return [
      ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
      row2,
      ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACKSPACE'],
    ];
  }, [dictionary?.preserveEnie]);

  const buildShareMessage = useCallback(() => {
    const playUrl = getPublicAppUrl('#wordle');
    if (status === 'playing') {
      return `Reto diario de Wordle (${length} letras) · ${today}\n¿Puedes adivinar la palabra de hoy?\nJuega aquí: ${playUrl}`;
    }
    const gridText = guesses
      .map((g) =>
        evaluateGuess(g, target)
          .map((s) => (s === 'correct' ? '⬛' : s === 'present' ? '◩' : '▫️'))
          .join('')
      )
      .join('\n');
    const header =
      mode === 'daily'
        ? `Juegos by XivIoT · Wordle ${today} (${length} letras) ${status === 'won' ? guesses.length : 'X'}/6`
        : `Juegos by XivIoT · Wordle Ilimitado (${length} letras) ${status === 'won' ? guesses.length : 'X'}/6`;
    return `${header}\n\n${gridText}\n\nJuega aquí: ${playUrl}`;
  }, [status, length, today, guesses, target, mode]);

  const shareResult = async () => {
    const payload = buildShareMessage();
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('No se pudo copiar al portapapeles');
    }
  };

  if (!dictionary) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-neutral-500">
        Cargando diccionario español...
      </div>
    );
  }

  const lengthStats = stats.wordle[length] || {
    played: 0,
    won: 0,
    currentStreak: 0,
    maxStreak: 0,
    distribution: [0, 0, 0, 0, 0, 0],
  };

  // Measure available grid area so 6 rows + optional banner never overlap the keyboard
  const gapPx = gridBoxSize.width > 0 && gridBoxSize.width < 380 ? 5 : 7;
  const endBannerReserve = status !== 'playing' ? 52 : 0;
  const tilePx = (() => {
    if (gridBoxSize.width <= 0 || gridBoxSize.height <= 0) {
      return length <= 5 ? 44 : length === 6 ? 40 : 36;
    }
    const maxW = Math.floor((gridBoxSize.width - gapPx * (length - 1) - 4) / length);
    const usableH = Math.max(140, gridBoxSize.height - endBannerReserve);
    const maxH = Math.floor((usableH - gapPx * (MAX_ATTEMPTS - 1) - 4) / MAX_ATTEMPTS);
    return Math.max(24, Math.min(56, maxW, maxH));
  })();
  const tileFontClass =
    tilePx >= 46 ? 'text-xl sm:text-2xl' : tilePx >= 36 ? 'text-base sm:text-lg' : 'text-sm';

  const getTileStyle = (st: LetterState) => {
    switch (st) {
      case 'correct':
        return 'bg-neutral-950 text-white border-2 border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white';
      case 'present':
        return 'bg-neutral-200 text-neutral-950 border-2 border-dashed border-neutral-900 dark:bg-neutral-700 dark:text-white dark:border-neutral-100';
      case 'absent':
        return 'bg-neutral-100 text-neutral-400 border border-neutral-300 dark:bg-neutral-900 dark:text-neutral-600 dark:border-neutral-800';
      case 'tbd':
        return 'bg-white text-neutral-950 border-2 border-neutral-500 dark:bg-[#171717] dark:text-white dark:border-neutral-400 animate-tile-pop';
      default:
        return 'bg-white/60 text-transparent border border-neutral-300 dark:bg-[#171717]/60 dark:border-neutral-800';
    }
  };

  const getKeyStyle = (st?: LetterState) => {
    switch (st) {
      case 'correct':
        return 'bg-neutral-950 text-white border-neutral-950 dark:bg-white dark:text-neutral-950 dark:border-white';
      case 'present':
        return 'bg-neutral-300 text-neutral-950 border-2 border-dashed border-neutral-900 dark:bg-neutral-700 dark:text-white dark:border-neutral-100';
      case 'absent':
        return 'bg-neutral-200/50 text-neutral-400 border-neutral-200 dark:bg-neutral-900/60 dark:text-neutral-600 dark:border-neutral-800';
      default:
        return 'bg-white text-neutral-950 border-neutral-300 hover:bg-neutral-100 dark:bg-[#1c1c1c] dark:text-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800';
    }
  };

  return (
    <div className="w-full h-full flex flex-col items-center justify-between py-1 sm:py-2 px-2 sm:px-4 max-w-2xl mx-auto overflow-y-auto native-scroll">
      {/* Status / Toast bar */}
      <div className="h-7 sm:h-8 flex items-center justify-center gap-3 shrink-0">
        {message ? (
          <div className="px-3.5 py-1 rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold shadow-md">
            {message}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
            <span>{mode === 'daily' ? `Palabra del día · ${today}` : 'Modo ilimitado'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{length} letras</span>
            <button
              type="button"
              onClick={() => setShowStatsModal(true)}
              aria-label="Ver estadísticas de Wordle"
              className="ml-1 p-1.5 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
            >
              <IconTrophy className="w-4 h-4" />
            </button>
            {mode === 'daily' && (
              <a
                href={buildWhatsAppHref(buildShareMessage())}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Compartir palabra del día por WhatsApp"
                title="Compartir por WhatsApp"
                className="p-1.5 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300"
              >
                <IconWhatsApp className="w-4 h-4" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Grid */}
      <div
        ref={gridBoxRef}
        className="flex-1 w-full flex flex-col items-center justify-center min-h-0 overflow-hidden my-0.5"
      >
        <div className="flex flex-col" style={{ gap: `${gapPx}px` }}>
          {Array.from({ length: MAX_ATTEMPTS }).map((_, rowIdx) => {
            const isSubmitted = rowIdx < guesses.length;
            const isCurrent = rowIdx === guesses.length && status === 'playing';
            const word = isSubmitted ? guesses[rowIdx] : isCurrent ? currentGuess : '';
            const evals = isSubmitted ? evaluateGuess(word, target) : null;

            return (
              <div
                key={rowIdx}
                className={`flex ${isCurrent && shakeRow ? 'animate-wordle-shake' : ''}`}
                style={{ gap: `${gapPx}px` }}
              >
                {Array.from({ length }).map((__, colIdx) => {
                  const char = word[colIdx] || '';
                  const cellState: LetterState = evals
                    ? evals[colIdx]
                    : char
                    ? 'tbd'
                    : 'empty';

                  return (
                    <div
                      key={colIdx}
                      style={{ width: `${tilePx}px`, height: `${tilePx}px` }}
                      className={`relative rounded-xl font-mono-tabular font-bold flex items-center justify-center select-none transition-colors duration-150 ${tileFontClass} ${getTileStyle(
                        cellState
                      )}`}
                    >
                      {char}
                      {cellState === 'present' && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-neutral-950 dark:bg-white"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* End of round action banner */}
        {status !== 'playing' && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={shareResult}
              className="h-9 sm:min-h-[42px] px-3 sm:px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center gap-1.5 active:scale-[0.98] transition-transform"
            >
              {copied ? <IconCheck className="w-3.5 h-3.5" /> : <IconShare className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
            <a
              href={buildWhatsAppHref(buildShareMessage())}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 sm:min-h-[42px] px-3 sm:px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center gap-1.5 active:scale-[0.98] transition-transform"
            >
              <IconWhatsApp className="w-3.5 h-3.5" />
              WhatsApp
            </a>
            {mode === 'unlimited' ? (
              <button
                type="button"
                onClick={startNewUnlimited}
                className="h-9 sm:min-h-[42px] px-3 sm:px-4 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-xs font-semibold text-neutral-950 dark:text-white active:scale-[0.98] transition-transform"
              >
                Siguiente palabra
              </button>
            ) : (
              <div className="h-9 sm:min-h-[42px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-[#171717]/80 flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                <span>Próximo:</span>
                <span className="font-mono-tabular font-semibold text-neutral-950 dark:text-white">
                  {countdown}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* QWERTY Touch Keyboard */}
      <div className="w-full max-w-lg shrink-0 flex flex-col gap-1 pb-0.5 select-none">
        {keyboardRows.map((row, rIdx) => (
          <div key={rIdx} className="flex justify-center gap-1">
            {row.map((key) => {
              const isAction = key === 'ENTER' || key === 'BACKSPACE';
              const st = isAction ? undefined : keyStatuses[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKey(key)}
                  aria-label={key === 'BACKSPACE' ? 'Borrar letra' : key === 'ENTER' ? 'Enviar palabra' : key}
                  className={`h-[clamp(34px,5.4dvh,46px)] rounded-xl border font-semibold text-[11px] sm:text-sm flex items-center justify-center transition-transform active:scale-[0.96] ${
                    isAction ? 'px-2 sm:px-3.5 flex-[1.45]' : 'flex-1 min-w-0'
                  } ${getKeyStyle(st)}`}
                >
                  {key === 'BACKSPACE' ? (
                    <IconBackspace className="w-4 h-4 sm:w-5 sm:h-5" />
                  ) : key === 'ENTER' ? (
                    'ENVIAR'
                  ) : (
                    key
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Wordle Stats Modal */}
      {showStatsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setShowStatsModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                Estadísticas · {length} letras
              </h3>
              <button
                type="button"
                onClick={() => setShowStatsModal(false)}
                className="min-h-[36px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300"
              >
                Cerrar
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Jugadas', val: lengthStats.played },
                {
                  label: '% Éxito',
                  val: lengthStats.played ? Math.round((lengthStats.won / lengthStats.played) * 100) : 0,
                },
                { label: 'Racha', val: lengthStats.currentStreak },
                { label: 'Máxima', val: lengthStats.maxStreak },
              ].map((item) => (
                <div key={item.label} className="py-2">
                  <div className="font-mono-tabular text-xl font-bold text-neutral-950 dark:text-white">
                    {item.val}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Distribución de intentos
              </div>
              {lengthStats.distribution.map((count, i) => {
                const maxDist = Math.max(1, ...lengthStats.distribution);
                const pct = Math.max(10, Math.round((count / maxDist) * 100));
                return (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="font-mono-tabular w-3 text-neutral-500">{i + 1}</span>
                    <div className="flex-1 bg-neutral-100 dark:bg-neutral-800 rounded-md overflow-hidden h-5">
                      <div
                        className="h-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-mono-tabular text-[11px] font-semibold flex items-center justify-end pr-2"
                        style={{ width: `${count === 0 ? 10 : pct}%` }}
                      >
                        {count}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
