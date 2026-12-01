import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { DictionaryData, dictionaryService } from '../../services/dictionaryService';
import { soundService } from '../../services/soundService';
import { storageService, SuiteStats } from '../../services/storageService';
import { IconLightbulb, IconRefresh } from '../../components/Icons';

export type WordChainMode = 'ai' | 'survival';

interface ChainEntry {
  word: string;
  by: 'player' | 'ai' | 'seed';
  linkLen: number;
}

interface WordChainGameProps {
  dictionary: DictionaryData | null;
  mode: WordChainMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

const SURVIVAL_INITIAL_SEC = 18;

export const WordChainGame: React.FC<WordChainGameProps> = ({
  dictionary,
  mode,
  restartNonce,
  stats,
  onStatsChange,
  onMetaChange,
}) => {
  const [chain, setChain] = useState<ChainEntry[]>([]);
  const [input, setInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gameOver, setGameOver] = useState<'none' | 'timeout' | 'no_words' | 'ai_stuck'>('none');
  const [timeLeft, setTimeLeft] = useState(SURVIVAL_INITIAL_SEC);
  const [hintWord, setHintWord] = useState<string | null>(null);
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsCompactViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const focusInput = useCallback(() => {
    const el = inputRef.current;
    if (el) {
      el.focus({ preventScroll: true });
    }
  }, []);

  const usedSet = useMemo(() => new Set(chain.map((c) => c.word)), [chain]);
  const lastWord = chain.length > 0 ? chain[chain.length - 1].word : '';

  // Compute required prefix (2 letters if unused matches exist, else 1 letter)
  const targetPrefix = useMemo(() => {
    if (!dictionary || !lastWord) return { prefix: '', len: 2 };
    const p2 = lastWord.slice(-2);
    const list2 = (dictionary.byPrefix2.get(p2) || []).filter((w) => !usedSet.has(w) && w.length >= 3);
    if (list2.length > 0) return { prefix: p2, len: 2 };
    const p1 = lastWord.slice(-1);
    return { prefix: p1, len: 1 };
  }, [dictionary, lastWord, usedSet]);

  const startSession = useCallback(() => {
    if (!dictionary) return;
    const candidates = dictionary.byLength.get(5) || dictionary.allWords;
    const seed = candidates[Math.floor(Math.random() * candidates.length)] || 'CARTA';
    setChain([{ word: seed, by: 'seed', linkLen: 0 }]);
    setInput('');
    setErrorMsg(null);
    setGameOver('none');
    setHintWord(null);
    setTimeLeft(SURVIVAL_INITIAL_SEC);
  }, [dictionary]);

  const handleNewGameClick = useCallback(() => {
    flushSync(() => {
      startSession();
    });
    focusInput();
  }, [startSession, focusInput]);

  useEffect(() => {
    startSession();
  }, [startSession, mode, restartNonce]);

  useEffect(() => {
    if (dictionary && gameOver === 'none') {
      const id = window.requestAnimationFrame(() => focusInput());
      return () => window.cancelAnimationFrame(id);
    }
  }, [dictionary, gameOver, mode, restartNonce, focusInput]);

  const playerCount = useMemo(
    () => chain.filter((c) => c.by === 'player').length,
    [chain]
  );

  useEffect(() => {
    const best =
      mode === 'ai' ? stats.wordChain.bestStreakAI : stats.wordChain.bestStreakSurvival;
    onMetaChange(`Cadena ${playerCount} · Récord ${best}`);
  }, [playerCount, mode, stats.wordChain, onMetaChange]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = isCompactViewport ? 0 : listRef.current.scrollHeight;
    }
  }, [chain, isCompactViewport]);

  const recordScore = useCallback(
    (score: number) => {
      if (score <= 0) return;
      const updated = storageService.updateStats((prev) => ({
        ...prev,
        wordChain: {
          bestStreakAI:
            mode === 'ai'
              ? Math.max(prev.wordChain.bestStreakAI, score)
              : prev.wordChain.bestStreakAI,
          bestStreakSurvival:
            mode === 'survival'
              ? Math.max(prev.wordChain.bestStreakSurvival, score)
              : prev.wordChain.bestStreakSurvival,
          gamesPlayed: prev.wordChain.gamesPlayed + 1,
          totalWordsChained: prev.wordChain.totalWordsChained + score,
        },
      }));
      onStatsChange(updated);
    },
    [mode, onStatsChange]
  );

  // Survival countdown
  useEffect(() => {
    if (mode !== 'survival' || gameOver !== 'none' || !dictionary) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setGameOver('timeout');
          soundService.error();
          recordScore(playerCount);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, gameOver, dictionary, playerCount, recordScore]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dictionary || gameOver !== 'none') return;

    const clean = dictionaryService.normalizeWord(input, dictionary.preserveEnie);
    setInput('');
    setHintWord(null);

    if (clean.length < 3) {
      soundService.error();
      setErrorMsg('Mínimo 3 letras');
      focusInput();
      return;
    }
    if (!dictionary.allSet.has(clean)) {
      soundService.error();
      setErrorMsg(`"${clean}" no figura en el diccionario`);
      focusInput();
      return;
    }
    if (usedSet.has(clean)) {
      soundService.error();
      setErrorMsg(`"${clean}" ya fue usada en esta sesión`);
      focusInput();
      return;
    }
    if (!clean.startsWith(targetPrefix.prefix)) {
      soundService.error();
      setErrorMsg(`Debe empezar por "${targetPrefix.prefix}"`);
      focusInput();
      return;
    }

    setErrorMsg(null);
    soundService.step();

    const nextUsed = new Set(usedSet);
    nextUsed.add(clean);
    const playerEntry: ChainEntry = {
      word: clean,
      by: 'player',
      linkLen: targetPrefix.len,
    };

    if (mode === 'survival') {
      setChain((prev) => [...prev, playerEntry]);
      const nextLimit = Math.max(10, SURVIVAL_INITIAL_SEC - Math.floor((playerCount + 1) / 5));
      setTimeLeft(nextLimit);
      focusInput();
      return;
    }

    // AI Turn
    const aiP2 = clean.slice(-2);
    let aiCandidates = (dictionary.byPrefix2.get(aiP2) || []).filter(
      (w) => !nextUsed.has(w) && w.length >= 3
    );
    let aiLinkLen = 2;

    if (aiCandidates.length === 0) {
      const aiP1 = clean.slice(-1);
      aiCandidates = (dictionary.byPrefix1.get(aiP1) || []).filter(
        (w) => !nextUsed.has(w) && w.length >= 3
      );
      aiLinkLen = 1;
    }

    if (aiCandidates.length === 0) {
      setChain((prev) => [...prev, playerEntry]);
      setGameOver('ai_stuck');
      soundService.win();
      recordScore(playerCount + 1);
      return;
    }

    const aiChoice = aiCandidates[Math.floor(Math.random() * aiCandidates.length)];
    const aiEntry: ChainEntry = { word: aiChoice, by: 'ai', linkLen: aiLinkLen };
    setChain((prev) => [...prev, playerEntry, aiEntry]);
    focusInput();
  };

  const showHint = () => {
    if (!dictionary || gameOver !== 'none') return;
    const pool =
      targetPrefix.len === 2
        ? dictionary.byPrefix2.get(targetPrefix.prefix) || []
        : dictionary.byPrefix1.get(targetPrefix.prefix) || [];
    const avail = pool.filter((w) => !usedSet.has(w) && w.length >= 3);
    if (avail.length === 0) {
      setGameOver('no_words');
      recordScore(playerCount);
      return;
    }
    soundService.tap();
    setHintWord(avail[Math.floor(Math.random() * avail.length)]);
    focusInput();
  };

  const displayedChain = useMemo(() => {
    const indexed = chain.map((entry, idx) => ({
      entry,
      idx,
      nextLinkLen: idx === chain.length - 1 ? targetPrefix.len : chain[idx + 1]?.linkLen ?? 2,
    }));
    return isCompactViewport ? indexed.reverse() : indexed;
  }, [chain, targetPrefix.len, isCompactViewport]);

  if (!dictionary) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-neutral-500">
        Cargando diccionario...
      </div>
    );
  }

  const lastPrefixSplit = Math.max(0, lastWord.length - targetPrefix.len);

  return (
    <div className="w-full h-full max-w-xl mx-auto flex flex-col py-1.5 sm:py-2 px-3 sm:px-6 gap-2.5 sm:gap-3">
      {/* Top status summary */}
      <div className="order-1 flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
        <div className="flex items-center gap-4">
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Racha</div>
            <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
              {playerCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Siguiente prefijo</div>
            <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
              {targetPrefix.prefix}—
            </div>
          </div>
        </div>

        {mode === 'survival' ? (
          <div className="text-right">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Tiempo restante</div>
            <div
              className={`font-mono-tabular text-xl font-bold ${
                timeLeft <= 5
                  ? 'underline decoration-2 text-neutral-950 dark:text-white'
                  : 'text-neutral-900 dark:text-neutral-100'
              }`}
            >
              {String(timeLeft).padStart(2, '0')}s
            </div>
          </div>
        ) : (
          <div className="text-right">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Récord IA</div>
            <div className="font-mono-tabular text-lg font-bold text-neutral-950 dark:text-white">
              {Math.max(stats.wordChain.bestStreakAI, playerCount)}
            </div>
          </div>
        )}
      </div>

      {/* Prominent Writing Box / Game Over (top-middle on mobile, bottom on desktop) */}
      <div className="order-2 lg:order-3 shrink-0">
        {gameOver !== 'none' ? (
          <div className="p-4 rounded-2xl bg-white dark:bg-[#171717] border-2 border-neutral-900 dark:border-neutral-200 flex items-center justify-between gap-3 shadow-sm">
            <div>
              <div className="text-sm font-bold text-neutral-950 dark:text-white">
                {gameOver === 'ai_stuck'
                  ? '¡Has vencido a la IA!'
                  : gameOver === 'timeout'
                  ? 'Tiempo agotado'
                  : 'Sin palabras disponibles'}
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Racha final: <span className="font-mono-tabular font-semibold">{playerCount}</span> palabras
              </div>
            </div>
            <button
              type="button"
              onClick={handleNewGameClick}
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center gap-2 shrink-0"
            >
              <IconRefresh className="w-4 h-4" />
              Nueva partida
            </button>
          </div>
        ) : (
          <div
            onClick={focusInput}
            className="p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-[#171717] border-2 border-neutral-900 dark:border-neutral-200 shadow-sm space-y-2"
          >
            <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
              <div className="text-neutral-500 dark:text-neutral-400 truncate">
                Última:{' '}
                <span className="font-mono-tabular font-semibold text-neutral-950 dark:text-white">
                  {lastWord.slice(0, lastPrefixSplit)}
                  <span className="underline decoration-2 font-bold">
                    {lastWord.slice(lastPrefixSplit)}
                  </span>
                </span>
              </div>
              <div className="font-mono-tabular font-bold text-neutral-950 dark:text-white shrink-0">
                Empieza por {targetPrefix.prefix}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                ref={inputRef}
                data-wordchain-input="true"
                type="text"
                autoFocus
                inputMode="text"
                enterKeyHint="send"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Escribe desde ${targetPrefix.prefix}...`}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                autoCapitalize="characters"
                className="flex-1 min-w-0 min-h-[48px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#111111] border border-neutral-300 dark:border-neutral-700 font-mono-tabular text-base font-bold uppercase tracking-wide text-neutral-950 dark:text-white placeholder:normal-case placeholder:font-sans placeholder:font-normal placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              />
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={showHint}
                aria-label="Mostrar pista"
                className="min-h-[48px] w-12 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111111] text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.97]"
              >
                <IconLightbulb className="w-4 h-4" />
              </button>
              <button
                type="submit"
                onPointerDown={(e) => e.preventDefault()}
                className="min-h-[48px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold shrink-0 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors active:scale-[0.98]"
              >
                Enviar
              </button>
            </form>

            {errorMsg && (
              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 px-0.5">
                {errorMsg}
              </div>
            )}
            {hintWord && (
              <div className="text-xs text-neutral-600 dark:text-neutral-300 px-0.5">
                Sugerencia: <span className="font-mono-tabular font-bold">{hintWord}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chain history */}
      <div
        ref={listRef}
        className="order-3 lg:order-2 flex-1 min-h-0 overflow-y-auto native-scroll pr-1 divide-y divide-neutral-200/70 dark:divide-neutral-800/70"
      >
        {displayedChain.map(({ entry, idx, nextLinkLen }) => {
          const prefixPart = entry.linkLen > 0 ? entry.word.slice(0, entry.linkLen) : '';
          const bodyStart = entry.linkLen;
          const midPart = entry.word.slice(bodyStart, Math.max(bodyStart, entry.word.length - nextLinkLen));
          const suffixPart = entry.word.slice(Math.max(bodyStart, entry.word.length - nextLinkLen));

          return (
            <div
              key={`${entry.word}-${idx}`}
              className="py-2.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono-tabular text-xs text-neutral-400 dark:text-neutral-500 w-6">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="font-mono-tabular text-base sm:text-lg tracking-wide text-neutral-950 dark:text-white">
                  {prefixPart && <span className="underline decoration-2">{prefixPart}</span>}
                  <span>{midPart}</span>
                  <span className="font-bold">{suffixPart}</span>
                </span>
              </div>
              <span className="text-xs text-neutral-500 dark:text-neutral-400 shrink-0">
                {entry.by === 'seed' ? 'Inicio' : entry.by === 'ai' ? 'IA' : 'Tú'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
