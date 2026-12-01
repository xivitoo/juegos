import { SuiteStats } from './storageService';

const DEFAULT_PUBLIC_URL = 'https://xivitoo.github.io/juegos/';

export function getPublicAppUrl(hash = ''): string {
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
    const cleanPath = window.location.pathname.endsWith('/')
      ? window.location.pathname
      : `${window.location.pathname}/`;
    return `${window.location.origin}${cleanPath}${hash}`;
  }
  return `${DEFAULT_PUBLIC_URL}${hash}`;
}

export function buildWhatsAppHref(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function fmtTime(sec: number | null): string {
  if (sec === null || sec < 0) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function buildRecordsShareText(stats: SuiteStats, chips: number): string {
  const wordleWon = Object.values(stats.wordle).reduce((a, b) => a + b.won, 0);
  const wordlePlayed = Object.values(stats.wordle).reduce((a, b) => a + b.played, 0);
  const wordleMaxStreak = Math.max(...Object.values(stats.wordle).map((s) => s.maxStreak), 0);

  const lines = [
    'Mis récords en Juegos by XivIoT:',
    `- Wordle (4–8): ${wordleWon}/${wordlePlayed} ganadas (racha máx: ${wordleMaxStreak})`,
    `- Palabras Encadenadas: IA ${stats.wordChain.bestStreakAI} · Supervivencia ${stats.wordChain.bestStreakSurvival}`,
    `- Mastermind: ${stats.mastermind.won}/${stats.mastermind.played} (mín: ${stats.mastermind.bestAttempts ?? '—'} intentos)`,
    `- Blackjack: ${stats.blackjack.handsWon}/${stats.blackjack.handsPlayed} manos · Banco máx ${stats.blackjack.bestBank}`,
    `- Tragaperras: ${stats.slots.spins} giros · Premio máx ${stats.slots.biggestWin} · Banco ${chips} fichas`,
    `- Ruleta: ${stats.roulette.spins} giros · Premio máx ${stats.roulette.biggestWin}`,
    `- Solitario: ${stats.solitaire.won}/${stats.solitaire.played} · Mejor ${fmtTime(stats.solitaire.bestTime)}`,
    `- Brisca: ${stats.brisca.won}/${stats.brisca.played} · Máx ${stats.brisca.bestScore} pts`,
    `- Sudoku: F ${fmtTime(stats.sudoku.bestTimeEasy)} · M ${fmtTime(stats.sudoku.bestTimeMedium)} · D ${fmtTime(stats.sudoku.bestTimeHard)}`,
    `- Buscaminas: 9×9 ${fmtTime(stats.minesweeper.bestTimeBeginner)} · 16×16 ${fmtTime(stats.minesweeper.bestTimeIntermediate)} · 30×16 ${fmtTime(stats.minesweeper.bestTimeExpert)}`,
    `- Ping Pong 2D: ${stats.pong.winsAI} victorias vs IA`,
    '',
    `Juega aquí: ${getPublicAppUrl()}`,
  ];
  return lines.join('\n');
}
