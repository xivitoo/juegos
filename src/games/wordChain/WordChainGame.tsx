import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { DictionaryData, dictionaryService } from '../../services/dictionaryService';
import { soundService } from '../../services/soundService';
import { HINT_COST_XOIN, storageService, SuiteStats } from '../../services/storageService';
import { useOnlineRoom } from '../../services/onlineClient';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { IconLightbulb, IconRefresh } from '../../components/Icons';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type WordChainMode = 'ai' | 'survival' | 'online';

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
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const SURVIVAL_INITIAL_SEC = 24;

export const WordChainGame: React.FC<WordChainGameProps> = ({
  dictionary,
  mode,
  restartNonce,
  stats,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const [chain, setChain] = useState<ChainEntry[]>([]);
  const [input, setInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gameOver, setGameOver] = useState<'none' | 'timeout' | 'no_words' | 'ai_stuck'>('none');
  const [timeLeft, setTimeLeft] = useState(SURVIVAL_INITIAL_SEC);
  const [hintWord, setHintWord] = useState<string | null>(null);
  const [roundNonce, setRoundNonce] = useState(0);
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const onlineRecordedMatchRef = useRef<string>('');

  const focusInput = useCallback(() => {
    const el = inputRef.current;
    if (el) {
      el.focus({ preventScroll: true });
    }
  }, []);

  const handleOnlineWordError = useCallback(
    (msg: string) => {
      soundService.error();
      setErrorMsg(msg);
      focusInput();
    },
    [focusInput]
  );

  const online = useOnlineRoom({
    gameId: 'wordChain',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
    onWordChainError: handleOnlineWordError,
  });

  const onlineState =
    mode === 'online' &&
    online.room &&
    online.room.snapshot.gameId === 'wordChain'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    if (mode !== 'online' && online.room) {
      online.leaveRoom();
    }
  }, [mode, online.room, online.leaveRoom]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsCompactViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const usedSet = useMemo(() => new Set(chain.map((c) => c.word)), [chain]);
  const lastWord = chain.length > 0 ? chain[chain.length - 1].word : '';

  const targetPrefix = useMemo(() => {
    if (!dictionary || !lastWord) return { prefix: '', len: 2 };
    const p2 = lastWord.slice(-2);
    const list2 = (dictionary.byPrefix2.get(p2) || []).filter((w) => !usedSet.has(w) && w.length >= 3);
    if (list2.length > 0) return { prefix: p2, len: 2 };
    const p1 = lastWord.slice(-1);
    return { prefix: p1, len: 1 };
  }, [dictionary, lastWord, usedSet]);

  const startSession = useCallback(() => {
    if (!dictionary || mode === 'online') return;
    const candidates = dictionary.byLength.get(5) || dictionary.allWords;
    const seed = candidates[Math.floor(Math.random() * candidates.length)] || 'CARTA';
    setChain([{ word: seed, by: 'seed', linkLen: 0 }]);
    setInput('');
    setErrorMsg(null);
    setGameOver('none');
    setHintWord(null);
    setTimeLeft(SURVIVAL_INITIAL_SEC);
    setRoundNonce((n) => n + 1);
  }, [dictionary, mode]);

  const handleNewGameClick = useCallback(() => {
    flushSync(() => {
      startSession();
    });
    if (!isCompactViewport) {
      focusInput();
    }
  }, [startSession, focusInput, isCompactViewport]);

  useEffect(() => {
    if (mode !== 'online') {
      startSession();
    }
  }, [startSession, mode, restartNonce]);

  useEffect(() => {
    if (!isCompactViewport && mode !== 'online' && dictionary && gameOver === 'none') {
      const id = window.requestAnimationFrame(() => focusInput());
      return () => window.cancelAnimationFrame(id);
    }
  }, [isCompactViewport, mode, dictionary, gameOver, restartNonce, focusInput]);

  // Auto-focus when it becomes my turn online (desktop only)
  const isOnlinePlaying =
    mode === 'online' &&
    online.room !== null &&
    online.room.playerCount === 2 &&
    onlineState !== null &&
    onlineState.phase !== 'waiting';
  const myOnlineSeat = online.room?.mySeat ?? 0;
  const isMyOnlineTurn =
    Boolean(isOnlinePlaying && onlineState && onlineState.phase === 'playing' && onlineState.turnSeat === myOnlineSeat);

  useEffect(() => {
    if (isMyOnlineTurn) {
      setErrorMsg(null);
      if (!isCompactViewport) {
        const id = window.requestAnimationFrame(() => focusInput());
        return () => window.cancelAnimationFrame(id);
      }
    }
  }, [isMyOnlineTurn, onlineState?.chain.length, focusInput, isCompactViewport]);

  // Clear input after valid chain growth online
  const prevOnlineChainLenRef = useRef(0);
  useEffect(() => {
    const len = onlineState?.chain.length ?? 0;
    if (len > prevOnlineChainLenRef.current) {
      setInput('');
      setErrorMsg(null);
      if (len > 1) soundService.step();
    }
    prevOnlineChainLenRef.current = len;
  }, [onlineState?.chain.length]);

  // Online finish stats & sfx
  useEffect(() => {
    if (!onlineState || !online.room) return;
    if (onlineState.phase === 'finished') {
      const key = `${online.room.roomCode}-${onlineState.chain.length}-${onlineState.winnerSeat}`;
      if (onlineRecordedMatchRef.current !== key) {
        onlineRecordedMatchRef.current = key;
        const iWon = onlineState.winnerSeat === online.room.mySeat;
        if (iWon) {
          soundService.win();
          storageService.addXoin(20, 'Victoria Palabras Online');
        } else soundService.error();

        const myWords = onlineState.chain.filter((c) => c.bySeat === online.room?.mySeat).length;
        const updated = storageService.updateStats((prev) => ({
          ...prev,
          wordChain: {
            ...prev.wordChain,
            gamesPlayed: prev.wordChain.gamesPlayed + 1,
            totalWordsChained: prev.wordChain.totalWordsChained + myWords,
          },
        }));
        onStatsChange(updated);
      }
    } else {
      onlineRecordedMatchRef.current = '';
    }
  }, [onlineState, online.room, onStatsChange]);

  const playerCount = useMemo(
    () => chain.filter((c) => c.by === 'player').length,
    [chain]
  );

  useEffect(() => {
    if (mode === 'online') {
      if (onlineState && onlineState.phase !== 'waiting') {
        const myWords = onlineState.chain.filter((c) => c.bySeat === myOnlineSeat).length;
        onMetaChange(`Online · Tus palabras: ${myWords}`);
      } else {
        onMetaChange('Palabras Online (2J)');
      }
      return;
    }
    const best =
      mode === 'ai' ? stats.wordChain.bestStreakAI : stats.wordChain.bestStreakSurvival;
    onMetaChange(`Cadena ${playerCount} · Récord ${best}`);
  }, [playerCount, mode, onlineState, myOnlineSeat, stats.wordChain, onMetaChange]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = isCompactViewport ? 0 : listRef.current.scrollHeight;
    }
  }, [chain, onlineState?.chain, isCompactViewport]);

  const recordScore = useCallback(
    (score: number) => {
      if (score <= 0 || mode === 'online') return;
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
          if (playerCount >= 10) {
            storageService.addXoin(15, 'Supervivencia Palabras');
          }
          recordScore(playerCount);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, gameOver, dictionary, playerCount, recordScore]);

  const turnTimer = useTurnTimer({
    enabled: mode === 'ai' && Boolean(dictionary) && gameOver === 'none',
    isTurnActive: mode === 'ai' && Boolean(dictionary) && gameOver === 'none',
    turnKey: chain.length,
    strikeKey: 'player',
    durationSec: 50,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (!dictionary || gameOver !== 'none' || mode !== 'ai') return;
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
      const bridgeWord = avail[Math.floor(Math.random() * avail.length)];
      soundService.step();
      setInput('');
      setHintWord(null);
      setErrorMsg('Tiempo agotado (1/2) · Turno cedido a la IA');
      setChain((prev) => [...prev, { word: bridgeWord, by: 'ai', linkLen: targetPrefix.len }]);
    },
    onForfeit: () => {
      if (gameOver !== 'none' || mode !== 'ai') return;
      soundService.error();
      setGameOver('timeout');
      setErrorMsg('2 turnos sin jugar · Victoria para la IA');
      recordScore(playerCount);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'online') {
      if (!isMyOnlineTurn || !input.trim()) return;
      online.sendAction({ type: 'wordchain:submit', word: input.trim() });
      return;
    }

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
      storageService.addXoin(20, 'Victoria en Palabras IA');
      recordScore(playerCount + 1);
      return;
    }

    const aiChoice = aiCandidates[Math.floor(Math.random() * aiCandidates.length)];
    const aiEntry: ChainEntry = { word: aiChoice, by: 'ai', linkLen: aiLinkLen };
    setChain((prev) => [...prev, playerEntry, aiEntry]);
    focusInput();
  };

  const showHint = () => {
    if (!dictionary || gameOver !== 'none' || mode === 'online') return;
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
    if (!storageService.spendXoin(HINT_COST_XOIN, 'Pista Palabras')) {
      soundService.error();
      focusInput();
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

  const displayedOnlineChain = useMemo(() => {
    if (!onlineState) return [];
    const arr = onlineState.chain;
    const indexed = arr.map((entry, idx) => ({
      entry,
      idx,
      nextLinkLen: idx === arr.length - 1 ? onlineState.targetLen : arr[idx + 1]?.linkLen ?? 2,
    }));
    return isCompactViewport ? indexed.reverse() : indexed;
  }, [onlineState, isCompactViewport]);

  // ---------------- RENDER ONLINE MODE ----------------
  if (mode === 'online') {
    if (!isOnlinePlaying || !onlineState || !online.room) {
      return (
        <OnlineRoomLobby
          gameId="wordChain"
          gameName="Palabras Encadenadas"
          subtitle="Duelo por turnos · 40s por palabra · Sin registro"
          connState={online.connState}
          room={online.room}
          errorMsg={online.errorMsg}
          onCreateRoom={online.createRoom}
          onJoinRoom={online.joinRoom}
          onLeaveRoom={online.leaveRoom}
        />
      );
    }

    const lastOnlineWord =
      onlineState.chain.length > 0
        ? onlineState.chain[onlineState.chain.length - 1].word
        : '';
    const lastSplit = Math.max(0, lastOnlineWord.length - onlineState.targetLen);
    const iWonOnline = onlineState.winnerSeat === myOnlineSeat;

    return (
      <div className="w-full h-full max-w-xl mx-auto flex flex-col py-1 sm:py-2 px-3 sm:px-6 gap-2 overflow-hidden">
        <OnlineRoomBar
          gameId="wordChain"
          gameName="Palabras Encadenadas"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        {/* Top status summary */}
        <div className="order-1 flex items-center justify-between py-1.5 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
          <div className="flex items-center gap-4">
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Turno</div>
              <div className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white">
                {onlineState.phase === 'finished'
                  ? 'Finalizado'
                  : isMyOnlineTurn
                  ? 'Tu turno'
                  : 'Turno del rival'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Prefijo</div>
              <div className="font-mono-tabular text-base sm:text-lg font-bold text-neutral-950 dark:text-white">
                {onlineState.targetPrefix}—
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Tiempo</div>
            <div
              className={`font-mono-tabular text-xl font-bold ${
                onlineState.timeLeft <= 5
                  ? 'underline decoration-2 text-neutral-950 dark:text-white'
                  : 'text-neutral-900 dark:text-neutral-100'
              }`}
            >
              {String(onlineState.timeLeft).padStart(2, '0')}s
            </div>
          </div>
        </div>

        {/* Prominent Writing Box / Game Over */}
        <div className="order-2 lg:order-3 shrink-0">
          {onlineState.phase === 'finished' ? (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#171717] border-2 border-neutral-900 dark:border-neutral-200 flex items-center justify-between gap-3 shadow-sm">
              <div>
                <div className="text-sm font-bold text-neutral-950 dark:text-white">
                  {iWonOnline ? '¡Has ganado el duelo!' : 'Gana tu rival'}
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                  {onlineState.endReason === 'timeout'
                    ? 'Tiempo agotado'
                    : 'Sin palabras disponibles'}
                </div>
              </div>
              <button
                type="button"
                disabled={onlineState.myRematchVoted}
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'room:rematch' });
                }}
                className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold flex items-center gap-2 shrink-0 disabled:opacity-60"
              >
                <IconRefresh className="w-4 h-4" />
                {onlineState.myRematchVoted
                  ? `Esperando (${onlineState.rematchVotes}/2)`
                  : `Revancha (${onlineState.rematchVotes}/2)`}
              </button>
            </div>
          ) : (
            <div
              onClick={isMyOnlineTurn ? focusInput : undefined}
              className={`p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-[#171717] border-2 shadow-sm space-y-2 ${
                isMyOnlineTurn
                  ? 'border-neutral-900 dark:border-neutral-200'
                  : 'border-neutral-200 dark:border-neutral-800 opacity-85'
              }`}
            >
              <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
                <div className="text-neutral-500 dark:text-neutral-400 truncate">
                  Última:{' '}
                  <span className="font-mono-tabular font-semibold text-neutral-950 dark:text-white">
                    {lastOnlineWord.slice(0, lastSplit)}
                    <span className="underline decoration-2 font-bold">
                      {lastOnlineWord.slice(lastSplit)}
                    </span>
                  </span>
                </div>
                <div className="font-mono-tabular font-bold text-neutral-950 dark:text-white shrink-0">
                  Empieza por {onlineState.targetPrefix}
                </div>
              </div>

              <form onSubmit={handleSubmit} className="flex gap-2">
                <input
                  ref={inputRef}
                  data-wordchain-input="true"
                  type="text"
                  disabled={!isMyOnlineTurn}
                  inputMode="text"
                  enterKeyHint="send"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    isMyOnlineTurn
                      ? `Escribe desde ${onlineState.targetPrefix}...`
                      : 'Esperando a tu rival...'
                  }
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  autoCapitalize="characters"
                  className="flex-1 min-w-0 min-h-[48px] px-3.5 rounded-xl bg-neutral-50 dark:bg-[#111111] border border-neutral-300 dark:border-neutral-700 font-mono-tabular text-base font-bold uppercase tracking-wide text-neutral-950 dark:text-white placeholder:normal-case placeholder:font-sans placeholder:font-normal placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!isMyOnlineTurn}
                  onPointerDown={(e) => e.preventDefault()}
                  className="min-h-[48px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-semibold shrink-0 disabled:opacity-40"
                >
                  Enviar
                </button>
              </form>

              {errorMsg && (
                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 px-0.5">
                  {errorMsg}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Chain History */}
        <div
          ref={listRef}
          className="order-3 lg:order-2 flex-1 min-h-0 overflow-y-auto native-scroll pr-1 divide-y divide-neutral-200/70 dark:divide-neutral-800/70"
        >
          {displayedOnlineChain.map(({ entry, idx, nextLinkLen }) => {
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
                  {entry.bySeat === 'seed'
                    ? 'Inicio'
                    : entry.bySeat === myOnlineSeat
                    ? 'Tú'
                    : 'Rival'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (!dictionary) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-neutral-500">
        Cargando diccionario...
      </div>
    );
  }

  const lastPrefixSplit = Math.max(0, lastWord.length - targetPrefix.len);

  return (
    <div className="w-full h-full max-w-xl mx-auto flex flex-col py-1.5 sm:py-2 px-3 sm:px-6 gap-2 sm:gap-2.5 overflow-hidden">
      {mode === 'ai' && (
        <TurnTimerBar timer={turnTimer} label={`Tu turno · Empieza por ${targetPrefix.prefix}`} compact />
      )}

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
                  ? mode === 'ai'
                    ? '2 turnos sin jugar · Gana la IA'
                    : 'Tiempo agotado'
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
                aria-label={`Mostrar pista (${HINT_COST_XOIN} Xoin)`}
                title={`Pista (${HINT_COST_XOIN} Xoin)`}
                className="min-h-[48px] px-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111111] text-neutral-800 dark:text-neutral-200 flex items-center justify-center gap-1 shrink-0 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.97]"
              >
                <IconLightbulb className="w-4 h-4" />
                <span className="font-mono-tabular text-[11px] font-bold">{HINT_COST_XOIN}</span>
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
