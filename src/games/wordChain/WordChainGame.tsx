import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    startSession();
  }, [startSession, mode, restartNonce]);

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
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [chain]);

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
      return;
    }
    if (!dictionary.allSet.has(clean)) {
      soundService.error();
      setErrorMsg(`"${clean}" no figura en el diccionario`);
      return;
    }
    if (usedSet.has(clean)) {
      soundService.error();
      setErrorMsg(`"${clean}" ya fue usada en esta sesión`);
      return;
    }
    if (!clean.startsWith(targetPrefix.prefix)) {
      soundService.error();
      setErrorMsg(`Debe empezar por "${targetPrefix.prefix}"`);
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
  };

  if (!dictionary) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-neutral-500">
        Cargando diccionario...
      </div>
    );
  }

  return (
    <div className="w-full h-full max-w-xl mx-auto flex flex-col justify-between py-2 px-3 sm:px-6">
      {/* Top status summary */}
      <div className="flex items-center justify-between py-2 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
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

      {/* Chain history */}
      <div
        ref={listRef}
        className="flex-1 overflow-y-auto native-scroll my-3 pr-1 divide-y divide-neutral-200/70 dark:divide-neutral-800/70"
      >
        {chain.map((entry, idx) => {
          const isLast = idx === chain.length - 1;
          const prefixPart = entry.linkLen > 0 ? entry.word.slice(0, entry.linkLen) : '';
          const bodyStart = entry.linkLen;
          const suffixLen = isLast ? targetPrefix.len : chain[idx + 1]?.linkLen ?? 2;
          const midPart = entry.word.slice(bodyStart, Math.max(bodyStart, entry.word.length - suffixLen));
          const suffixPart = entry.word.slice(Math.max(bodyStart, entry.word.length - suffixLen));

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

      {/* Feedback / Game over / Input */}
      <div className="shrink-0 space-y-2 pb-1">
        {errorMsg && (
          <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 px-1">
            {errorMsg}
          </div>
        )}
        {hintWord && gameOver === 'none' && (
          <div className="text-xs text-neutral-600 dark:text-neutral-300 px-1">
            Sugerencia: <span className="font-mono-tabular font-bold">{hintWord}</span>
          </div>
        )}

        {gameOver !== 'none' ? (
          <div className="p-4 rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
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
              onClick={startSession}
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center gap-2"
            >
              <IconRefresh className="w-4 h-4" />
              Nueva partida
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Empieza por ${targetPrefix.prefix}...`}
              autoComplete="off"
              autoCapitalize="characters"
              className="flex-1 min-w-0 min-h-[46px] px-4 rounded-xl bg-white dark:bg-[#171717] border border-neutral-300 dark:border-neutral-700 font-mono-tabular text-sm uppercase text-neutral-950 dark:text-white placeholder:normal-case placeholder:font-sans placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
            />
            <button
              type="button"
              onClick={showHint}
              aria-label="Mostrar pista"
              className="min-h-[46px] w-11 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <IconLightbulb className="w-4 h-4" />
            </button>
            <button
              type="submit"
              className="min-h-[46px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs sm:text-sm font-semibold shrink-0 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors active:scale-[0.98]"
            >
              Enviar
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
