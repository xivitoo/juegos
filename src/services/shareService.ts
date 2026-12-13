import { SuiteStats } from './storageService';

const DEFAULT_PUBLIC_URL = 'https://xiviot.com/juegos/';

export function getPublicAppUrl(hash = ''): string {
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'xiviot.com' || window.location.hostname.endsWith('.xiviot.com'))
  ) {
    const cleanPath = window.location.pathname.endsWith('/')
      ? window.location.pathname
      : `${window.location.pathname}/`;
    return `https://xiviot.com${cleanPath}${hash}`;
  }
  return `${DEFAULT_PUBLIC_URL}${hash}`;
}

export function getRoomInviteUrl(gameId: string, roomCode: string): string {
  const code = encodeURIComponent(roomCode.trim().toUpperCase());
  if (typeof window !== 'undefined') {
    const base =
      window.location.hostname === 'xiviot.com' || window.location.hostname.endsWith('.xiviot.com')
        ? `https://xiviot.com${window.location.pathname}`
        : `${window.location.origin}${window.location.pathname}`;
    return `${base}?sala=${code}#${gameId}`;
  }
  return `${DEFAULT_PUBLIC_URL}?sala=${code}#${gameId}`;
}

export function buildWhatsAppHref(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildRoomWhatsAppHref(gameName: string, gameId: string, roomCode: string): string {
  const url = getRoomInviteUrl(gameId, roomCode);
  const message = `¡Únete a mi sala de ${gameName} en Juegos by XivIoT!\nCódigo de sala: ${roomCode}\nEntrar directo: ${url}`;
  return buildWhatsAppHref(message);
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
    `- Blackjack: ${stats.blackjack.handsWon}/${stats.blackjack.handsPlayed} manos · Saldo máx ${stats.blackjack.bestBank} Xoin`,
    `- Tragaperras: ${stats.slots.spins} giros · Premio máx ${stats.slots.biggestWin} Xoin · Cartera ${chips} Xoin`,
    `- Ruleta: ${stats.roulette.spins} giros · Premio máx ${stats.roulette.biggestWin} Xoin`,
    `- Solitario: ${stats.solitaire.won}/${stats.solitaire.played} · Mejor ${fmtTime(stats.solitaire.bestTime)}`,
    `- Brisca: ${stats.brisca.won}/${stats.brisca.played} · Máx ${stats.brisca.bestScore} pts`,
    `- Sudoku: F ${fmtTime(stats.sudoku.bestTimeEasy)} · M ${fmtTime(stats.sudoku.bestTimeMedium)} · D ${fmtTime(stats.sudoku.bestTimeHard)}`,
    `- Buscaminas: 9×9 ${fmtTime(stats.minesweeper.bestTimeBeginner)} · 16×16 ${fmtTime(stats.minesweeper.bestTimeIntermediate)} · 30×16 ${fmtTime(stats.minesweeper.bestTimeExpert)}`,
    `- Ping Pong 2D: ${stats.pong.winsAI} victorias vs IA`,
    `- Parchís: ${stats.parchis.won}/${stats.parchis.played} ganadas`,
    `- Hunde la Flota: ${stats.battleship.won}/${stats.battleship.played} ganadas`,
    `- 4 en Raya: ${stats.connect4.won}V · ${stats.connect4.drawn}E · ${stats.connect4.lost}D`,
    `- 3 en Raya: ${stats.tictactoe.won}V · ${stats.tictactoe.drawn}E · ${stats.tictactoe.lost}D`,
    `- Scrabble: ${stats.scrabble.won}/${stats.scrabble.played} · Máx ${stats.scrabble.bestScore} pts`,
    `- Virus!: ${stats.virus.won}/${stats.virus.played} ganadas`,
    `- La Oca: ${stats.oca.won}/${stats.oca.played} ganadas`,
    `- El Impostor: ${stats.impostor.won}/${stats.impostor.played} ganadas`,
    `- Pinturillo: Máx ${stats.pinturillo.bestScore} pts`,
    `- Yahtzee: Máx ${stats.yahtzee.bestScore} pts`,
    `- El Pueblo Duerme: ${stats.pueblo.won}/${stats.pueblo.played} ganadas`,
    `- Dominó: ${stats.domino.won}/${stats.domino.played} ganadas`,
    `- El Presidente: ${stats.presidente.won}/${stats.presidente.played} ganadas`,
    `- El Mentiroso: ${stats.mentiroso.won}/${stats.mentiroso.played} ganadas`,
    `- El UNO: ${stats.uno.won}/${stats.uno.played} ganadas`,
    `- La Ronda: ${stats.ronda.won}/${stats.ronda.played} ganadas`,
    `- Jenga 3D: Récord ${stats.jenga.bestScore} bloques`,
    `- El Chinchón: ${stats.chinchon.won}/${stats.chinchon.played} ganadas`,
    `- Póker Hold'em: ${stats.poker.won}/${stats.poker.played} · Máx ${stats.poker.bestScore}`,
    `- Monopoly: ${stats.monopoly.won}/${stats.monopoly.played} ganadas`,
    `- Catan: ${stats.catan.won}/${stats.catan.played} ganadas`,
    `- Parejas de Cartas: ${stats.memory.won}/${stats.memory.played} ganadas`,
    `- Damas: ${stats.checkers.won}V · ${stats.checkers.drawn}E · ${stats.checkers.lost}D`,
    `- Ajedrez: ${stats.chess.won}V · ${stats.chess.drawn}E · ${stats.chess.lost}D`,
    `- Bingo 90: ${stats.bingo.won}/${stats.bingo.played} · Máx ${stats.bingo.bestScore}`,
    `- Cluedo: ${stats.cluedo.won}/${stats.cluedo.played} ganadas`,
    `- Billar 2D: ${stats.billiards.won}V · ${stats.billiards.lost}D`,
    `- Rummy de Fichas: ${stats.rummy.won}/${stats.rummy.played} ganadas`,
    `- Cartas contra la Humanidad: ${stats.humanidad.won}/${stats.humanidad.played} ganadas`,
    '',
    `Juega aquí: ${getPublicAppUrl()}`,
  ];
  return lines.join('\n');
}
