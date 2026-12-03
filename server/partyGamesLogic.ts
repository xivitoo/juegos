import type {
  ClientToServerMessage,
  ImpostorPublicState,
  PinturilloChatDTO,
  PinturilloPublicState,
  PinturilloStrokeDTO,
  PuebloChatDTO,
  PuebloPublicState,
  PuebloRole,
  RoomGameSnapshot,
} from './types.ts';

export interface ExtraRoomCtx {
  seats: ({ connected: boolean } | null)[];
  broadcast: () => void;
  sendError: (seat: number, message: string) => void;
  setNotice: (text: string | null) => void;
  addInterval: (fn: () => void, ms: number) => void;
  addTimeout: (fn: () => void, ms: number) => void;
  clearLoops: () => void;
}

export const IMPOSTOR_WORDS: { category: string; word: string }[] = [
  { category: 'Comida', word: 'Paella' },
  { category: 'Comida', word: 'Croqueta' },
  { category: 'Comida', word: 'Tortilla' },
  { category: 'Comida', word: 'Churros' },
  { category: 'Comida', word: 'Sushi' },
  { category: 'Comida', word: 'Pizza' },
  { category: 'Comida', word: 'Gazpacho' },
  { category: 'Lugares', word: 'Hospital' },
  { category: 'Lugares', word: 'Aeropuerto' },
  { category: 'Lugares', word: 'Submarino' },
  { category: 'Lugares', word: 'Playa' },
  { category: 'Lugares', word: 'Biblioteca' },
  { category: 'Lugares', word: 'Estadio' },
  { category: 'Lugares', word: 'Cine' },
  { category: 'Lugares', word: 'Gimnasio' },
  { category: 'Lugares', word: 'Museo' },
  { category: 'Deportes', word: 'Fútbol' },
  { category: 'Deportes', word: 'Tenis' },
  { category: 'Deportes', word: 'Baloncesto' },
  { category: 'Deportes', word: 'Natación' },
  { category: 'Deportes', word: 'Ciclismo' },
  { category: 'Deportes', word: 'Boxeo' },
  { category: 'Profesiones', word: 'Bombero' },
  { category: 'Profesiones', word: 'Astronauta' },
  { category: 'Profesiones', word: 'Cirujano' },
  { category: 'Profesiones', word: 'Detective' },
  { category: 'Profesiones', word: 'Cocinero' },
  { category: 'Profesiones', word: 'Arquitecto' },
  { category: 'Animales', word: 'Elefante' },
  { category: 'Animales', word: 'Pingüino' },
  { category: 'Animales', word: 'Delfín' },
  { category: 'Animales', word: 'Camaleón' },
  { category: 'Animales', word: 'Murciélago' },
  { category: 'Objetos', word: 'Paraguas' },
  { category: 'Objetos', word: 'Brújula' },
  { category: 'Objetos', word: 'Telescopio' },
  { category: 'Objetos', word: 'Guitarra' },
  { category: 'Objetos', word: 'Reloj' },
  { category: 'Objetos', word: 'Micrófono' },
  { category: 'Tecnología', word: 'Satélite' },
  { category: 'Tecnología', word: 'Dron' },
  { category: 'Tecnología', word: 'Teclado' },
  { category: 'Tecnología', word: 'Batería' },
];

export const PINTURILLO_WORDS: string[] = [
  'CASA', 'PERRO', 'GATO', 'AVION', 'BARCO', 'SOL', 'LUNA', 'ARBOL', 'GUITARRA', 'BICICLETA',
  'PIZZA', 'HAMBURGUESA', 'HELADO', 'CAMION', 'COHETE', 'CASTILLO', 'DRAGON', 'ROBOT', 'RELOJ',
  'LLAVE', 'CORONA', 'ESTRELLA', 'VOLCAN', 'PARAGUAS', 'GAFAS', 'ZAPATO', 'SOMBRERO', 'LIBRO',
  'CAMARA', 'TELEFONO', 'ORDENADOR', 'MANZANA', 'PLATANO', 'SANDIA', 'TIBURON', 'ELEFANTE',
  'JIRAFA', 'PULPO', 'MARIPOSA', 'PINGUINO', 'DINOSAURIO', 'FANTASMA', 'PIRATA', 'BOMBERO',
  'FUTBOL', 'TENIS', 'MONTAÑA', 'PUENTE', 'FAROL', 'ANCLA', 'ESPADA', 'ESCUDO', 'DIAMANTE',
  'NUBE', 'ARCOIRIS', 'TREN', 'SUBMARINO', 'HELICOPTERO', 'MICROFONO', 'CAFETERA', 'TIJERAS',
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeGuess(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// ---------------- 1. EL IMPOSTOR ----------------

export interface ImpostorInternal {
  kind: 'impostor';
  phase: 'waiting' | 'clues' | 'voting' | 'impostor_guess' | 'finished';
  round: number;
  activeSeats: number[];
  impostorSeats: number[];
  caughtImpostorSeat: number | null;
  category: string;
  secretWord: string;
  alive: boolean[];
  clues: (string | null)[];
  votes: (number | 'skip' | null)[];
  lastEventText: string;
  winnerSide: 'citizens' | 'impostor' | null;
  rematchVotes: boolean[];
}

export function createInitialImpostor(): ImpostorInternal {
  return {
    kind: 'impostor',
    phase: 'waiting',
    round: 1,
    activeSeats: [],
    impostorSeats: [],
    caughtImpostorSeat: null,
    category: '',
    secretWord: '',
    alive: [],
    clues: [],
    votes: [],
    lastEventText: 'Esperando jugadores (mínimo 3)...',
    winnerSide: null,
    rematchVotes: [],
  };
}

export function startImpostorMatch(g: ImpostorInternal, ctx: ExtraRoomCtx): void {
  const activeSeats: number[] = [];
  ctx.seats.forEach((s, idx) => {
    if (s) activeSeats.push(idx);
  });
  const totalSeats = Math.max(8, ctx.seats.length);
  const pick = IMPOSTOR_WORDS[Math.floor(Math.random() * IMPOSTOR_WORDS.length)];
  const impCount = activeSeats.length >= 7 ? 2 : 1;
  const shuffledSeats = shuffle(activeSeats);
  const impostors = shuffledSeats.slice(0, impCount);

  g.phase = 'clues';
  g.round = 1;
  g.activeSeats = activeSeats;
  g.impostorSeats = impostors;
  g.caughtImpostorSeat = null;
  g.category = pick.category;
  g.secretWord = pick.word;
  g.alive = Array.from({ length: totalSeats }, (_, i) => activeSeats.includes(i));
  g.clues = Array(totalSeats).fill(null);
  g.votes = Array(totalSeats).fill(null);
  g.winnerSide = null;
  g.rematchVotes = Array(totalSeats).fill(false);
  g.lastEventText = `Ronda 1 · Categoría: ${pick.category} · Enviad vuestra pista o pasad a votar`;
}

export function buildImpostorSnapshot(
  g: ImpostorInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const isImp = g.impostorSeats.includes(seat);
  const state: ImpostorPublicState = {
    phase: g.phase,
    round: g.round,
    mySeat: seat,
    myRole: isImp ? 'impostor' : 'citizen',
    category: g.category,
    secretWord: g.phase === 'finished' || !isImp ? g.secretWord : null,
    impostorSeats: g.phase === 'finished' ? g.impostorSeats : null,
    players: g.activeSeats.map((s) => ({
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      alive: Boolean(g.alive[s]),
      clue: g.clues[s] ?? null,
      votedFor: g.phase === 'voting' ? null : g.votes[s] ?? null,
      hasVoted: g.votes[s] !== null && g.votes[s] !== undefined,
    })),
    lastEventText: g.lastEventText,
    winnerSide: g.winnerSide,
    rematchVotes: g.rematchVotes.filter(Boolean).length,
    myRematchVoted: Boolean(g.rematchVotes[seat]),
  };
  return { gameId: 'impostor', state };
}

export function handleImpostorMessage(
  g: ImpostorInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (!g.activeSeats.includes(seat)) return false;

  if (msg.type === 'impostor:clue' && g.phase === 'clues') {
    if (!g.alive[seat]) return false;
    const clean = msg.clue.trim().slice(0, 28);
    if (!clean) return false;
    g.clues[seat] = clean;
    const allGiven = g.activeSeats.every((s) => !g.alive[s] || g.clues[s] !== null);
    if (allGiven) {
      g.phase = 'voting';
      g.votes.fill(null);
      g.lastEventText = 'Todas las pistas enviadas · ¡Hora de votar al impostor!';
    } else {
      g.lastEventText = `J${seat + 1} envió su pista`;
    }
    return true;
  }

  if (msg.type === 'impostor:call_vote' && g.phase === 'clues') {
    if (!g.alive[seat]) return false;
    g.phase = 'voting';
    g.votes.fill(null);
    g.lastEventText = `J${seat + 1} inició la votación · Elegid al sospechoso`;
    return true;
  }

  if (msg.type === 'impostor:vote' && g.phase === 'voting') {
    if (!g.alive[seat]) return false;
    if (msg.targetSeat !== 'skip' && (!g.alive[msg.targetSeat] || !g.activeSeats.includes(msg.targetSeat))) {
      return false;
    }
    g.votes[seat] = msg.targetSeat;

    const aliveSeats = g.activeSeats.filter((s) => g.alive[s]);
    if (!aliveSeats.every((s) => g.votes[s] !== null)) {
      return true;
    }

    // Tally votes
    const tally = new Map<number | 'skip', number>();
    for (const s of aliveSeats) {
      const v = g.votes[s]!;
      tally.set(v, (tally.get(v) || 0) + 1);
    }
    let bestKey: number | 'skip' = 'skip';
    let bestCount = -1;
    let tie = false;
    for (const [k, cnt] of tally.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestKey = k;
        tie = false;
      } else if (cnt === bestCount) {
        tie = true;
      }
    }

    if (tie || bestKey === 'skip') {
      g.round += 1;
      g.phase = 'clues';
      g.clues.fill(null);
      g.votes.fill(null);
      g.lastEventText = `Empate o voto omitido · Nadie fue expulsado. Ronda ${g.round}`;
      return true;
    }

    const expelled = bestKey;
    g.alive[expelled] = false;
    const aliveImps = g.activeSeats.filter((s) => g.alive[s] && g.impostorSeats.includes(s));
    const aliveCits = g.activeSeats.filter((s) => g.alive[s] && !g.impostorSeats.includes(s));

    if (g.impostorSeats.includes(expelled)) {
      if (aliveImps.length === 0) {
        g.caughtImpostorSeat = expelled;
        g.phase = 'impostor_guess';
        g.lastEventText = `¡J${expelled + 1} era el Impostor! Tiene 1 oportunidad de adivinar "${g.category}"`;
        return true;
      }
      g.round += 1;
      g.phase = 'clues';
      g.clues.fill(null);
      g.votes.fill(null);
      g.lastEventText = `J${expelled + 1} era impostor, pero aún queda ${aliveImps.length}. Ronda ${g.round}`;
      return true;
    }

    if (aliveImps.length >= aliveCits.length) {
      g.phase = 'finished';
      g.winnerSide = 'impostor';
      g.lastEventText = `J${expelled + 1} era ciudadano · ¡Gana el Impostor!`;
      return true;
    }

    g.round += 1;
    g.phase = 'clues';
    g.clues.fill(null);
    g.votes.fill(null);
    g.lastEventText = `J${expelled + 1} era inocente · Ronda ${g.round}`;
    return true;
  }

  if (msg.type === 'impostor:guess_word' && g.phase === 'impostor_guess') {
    if (seat !== g.caughtImpostorSeat && !g.impostorSeats.includes(seat)) return false;
    const guess = normalizeGuess(msg.word);
    if (!guess) return false;
    const target = normalizeGuess(g.secretWord);
    g.phase = 'finished';
    if (guess === target) {
      g.winnerSide = 'impostor';
      g.lastEventText = `¡El Impostor acertó la palabra "${g.secretWord}" y roba la victoria!`;
    } else {
      g.winnerSide = 'citizens';
      g.lastEventText = `El Impostor dijo "${msg.word.trim()}" y falló · ¡Ganan los Ciudadanos!`;
    }
    return true;
  }

  return false;
}

// ---------------- 2. PINTURILLO ----------------

export interface PinturilloInternal {
  kind: 'pinturillo';
  phase: 'waiting' | 'choosing' | 'drawing' | 'round_end' | 'finished';
  activeSeats: number[];
  turnCursor: number;
  totalTurns: number;
  drawerSeat: number;
  wordChoices: string[];
  secretWord: string;
  revealedIndices: Set<number>;
  timeLeft: number;
  strokes: PinturilloStrokeDTO[];
  chat: PinturilloChatDTO[];
  scores: number[];
  guessedThisTurn: boolean[];
  winnerSeat: number | null;
  statusText: string;
  rematchVotes: boolean[];
}

export function createInitialPinturillo(): PinturilloInternal {
  return {
    kind: 'pinturillo',
    phase: 'waiting',
    activeSeats: [],
    turnCursor: 0,
    totalTurns: 4,
    drawerSeat: 0,
    wordChoices: [],
    secretWord: '',
    revealedIndices: new Set(),
    timeLeft: 75,
    strokes: [],
    chat: [],
    scores: [],
    guessedThisTurn: [],
    winnerSeat: null,
    statusText: 'Esperando jugadores...',
    rematchVotes: [],
  };
}

function buildMaskedWord(word: string, revealed: Set<number>): string {
  return word
    .split('')
    .map((ch, idx) => (ch === ' ' ? '  ' : revealed.has(idx) ? ch : '_'))
    .join(' ');
}

function advancePinturilloTurn(g: PinturilloInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  const nextCursor = g.turnCursor + 1;
  if (nextCursor >= g.totalTurns || g.activeSeats.length < 2) {
    g.phase = 'finished';
    let bestSeat = g.activeSeats[0] ?? 0;
    let bestScore = -1;
    for (const s of g.activeSeats) {
      if ((g.scores[s] || 0) > bestScore) {
        bestScore = g.scores[s] || 0;
        bestSeat = s;
      }
    }
    g.winnerSeat = bestSeat;
    g.statusText = `¡Fin de la partida! Gana Jugador ${bestSeat + 1} con ${bestScore} pts`;
    ctx.broadcast();
    return;
  }

  g.turnCursor = nextCursor;
  setupPinturilloTurn(g, ctx);
}

function beginDrawingPhase(g: PinturilloInternal, chosenWord: string, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  g.phase = 'drawing';
  g.secretWord = chosenWord;
  g.revealedIndices = new Set();
  g.timeLeft = 75;
  g.strokes = [];
  g.guessedThisTurn.fill(false);
  g.statusText = `J${g.drawerSeat + 1} está dibujando (${chosenWord.length} letras)`;

  ctx.addInterval(() => {
    if (g.phase !== 'drawing') return;
    g.timeLeft -= 1;
    // Progressive letter hints at 45s and 20s
    if ((g.timeLeft === 45 || g.timeLeft === 20) && g.revealedIndices.size < Math.floor(g.secretWord.length / 2)) {
      const hidden = [];
      for (let i = 0; i < g.secretWord.length; i++) {
        if (!g.revealedIndices.has(i) && g.secretWord[i] !== ' ') hidden.push(i);
      }
      if (hidden.length > 0) {
        g.revealedIndices.add(hidden[Math.floor(Math.random() * hidden.length)]);
      }
    }
    if (g.timeLeft <= 0) {
      finishPinturilloRound(g, ctx, `¡Tiempo! La palabra era ${g.secretWord}`);
      return;
    }
    ctx.broadcast();
  }, 1000);
}

function finishPinturilloRound(g: PinturilloInternal, ctx: ExtraRoomCtx, text: string): void {
  ctx.clearLoops();
  g.phase = 'round_end';
  g.statusText = text;
  g.chat.push({
    id: `sys-${Date.now()}`,
    seat: null,
    text,
    system: true,
  });
  if (g.chat.length > 35) g.chat.shift();
  ctx.broadcast();

  ctx.addTimeout(() => {
    if (g.phase === 'round_end') {
      advancePinturilloTurn(g, ctx);
    }
  }, 3200);
}

function setupPinturilloTurn(g: PinturilloInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  g.drawerSeat = g.activeSeats[g.turnCursor % g.activeSeats.length];
  g.wordChoices = shuffle(PINTURILLO_WORDS).slice(0, 3);
  g.secretWord = '';
  g.revealedIndices = new Set();
  g.strokes = [];
  g.guessedThisTurn.fill(false);
  g.phase = 'choosing';
  g.timeLeft = 12;
  g.statusText = `J${g.drawerSeat + 1} está eligiendo palabra...`;

  ctx.addInterval(() => {
    if (g.phase !== 'choosing') return;
    g.timeLeft -= 1;
    if (g.timeLeft <= 0) {
      beginDrawingPhase(g, g.wordChoices[0] || 'CASA', ctx);
    }
    ctx.broadcast();
  }, 1000);
}

export function startPinturilloMatch(g: PinturilloInternal, ctx: ExtraRoomCtx): void {
  const activeSeats: number[] = [];
  ctx.seats.forEach((s, i) => {
    if (s) activeSeats.push(i);
  });
  const totalSeats = Math.max(8, ctx.seats.length);
  g.activeSeats = activeSeats;
  g.turnCursor = 0;
  const roundsPerPlayer = activeSeats.length <= 3 ? 2 : 1;
  g.totalTurns = activeSeats.length * roundsPerPlayer;
  g.scores = Array(totalSeats).fill(0);
  g.guessedThisTurn = Array(totalSeats).fill(false);
  g.chat = [{ id: 'start', seat: null, text: '¡Comienza Pinturillo!', system: true }];
  g.winnerSeat = null;
  g.rematchVotes = Array(totalSeats).fill(false);
  setupPinturilloTurn(g, ctx);
}

export function buildPinturilloSnapshot(
  g: PinturilloInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const showWord =
    seat === g.drawerSeat || g.phase === 'round_end' || g.phase === 'finished' || Boolean(g.guessedThisTurn[seat]);
  const state: PinturilloPublicState = {
    phase: g.phase,
    round: g.turnCursor + 1,
    totalRounds: g.totalTurns,
    drawerSeat: g.drawerSeat,
    wordChoices: g.phase === 'choosing' && seat === g.drawerSeat ? g.wordChoices : null,
    secretWord: showWord ? g.secretWord : null,
    maskedWord: g.secretWord ? buildMaskedWord(g.secretWord, g.revealedIndices) : '',
    timeLeft: g.timeLeft,
    strokes: g.strokes,
    chat: g.chat,
    players: g.activeSeats.map((s) => ({
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      score: g.scores[s] || 0,
      guessedThisTurn: Boolean(g.guessedThisTurn[s]),
    })),
    winnerSeat: g.winnerSeat,
    statusText: g.statusText,
    rematchVotes: g.rematchVotes.filter(Boolean).length,
    myRematchVoted: Boolean(g.rematchVotes[seat]),
  };
  return { gameId: 'pinturillo', state };
}

export function handlePinturilloMessage(
  g: PinturilloInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (!g.activeSeats.includes(seat)) return false;

  if (msg.type === 'pinturillo:pick_word' && g.phase === 'choosing') {
    if (seat !== g.drawerSeat) return false;
    if (!g.wordChoices.includes(msg.word)) return false;
    beginDrawingPhase(g, msg.word, ctx);
    return true;
  }

  if (g.phase === 'drawing' && seat === g.drawerSeat) {
    if (msg.type === 'pinturillo:stroke') {
      if (g.strokes.length < 180) {
        g.strokes.push(msg.stroke);
      }
      return true;
    }
    if (msg.type === 'pinturillo:undo') {
      g.strokes.pop();
      return true;
    }
    if (msg.type === 'pinturillo:clear') {
      g.strokes = [];
      return true;
    }
  }

  if (msg.type === 'pinturillo:guess' && (g.phase === 'drawing' || g.phase === 'round_end')) {
    const cleanText = msg.text.trim().slice(0, 60);
    if (!cleanText) return false;

    if (
      g.phase === 'drawing' &&
      seat !== g.drawerSeat &&
      !g.guessedThisTurn[seat] &&
      normalizeGuess(cleanText) === normalizeGuess(g.secretWord)
    ) {
      g.guessedThisTurn[seat] = true;
      const pts = Math.max(25, 40 + g.timeLeft);
      g.scores[seat] = (g.scores[seat] || 0) + pts;
      g.scores[g.drawerSeat] = (g.scores[g.drawerSeat] || 0) + 25;
      g.chat.push({
        id: `hit-${Date.now()}-${seat}`,
        seat: null,
        text: `¡Jugador ${seat + 1} ha acertado la palabra (+${pts} pts)!`,
        system: true,
        correct: true,
      });
      if (g.chat.length > 35) g.chat.shift();

      const others = g.activeSeats.filter((s) => s !== g.drawerSeat && Boolean(ctx.seats[s]?.connected));
      if (others.length > 0 && others.every((s) => g.guessedThisTurn[s])) {
        finishPinturilloRound(g, ctx, `¡Todos acertaron "${g.secretWord}"!`);
      }
      return true;
    }

    // Never leak secret word into public chat if drawer or already-guessed types it
    if (seat === g.drawerSeat || g.guessedThisTurn[seat]) {
      if (normalizeGuess(cleanText) === normalizeGuess(g.secretWord)) {
        return false;
      }
    }

    g.chat.push({
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      seat,
      text: cleanText,
    });
    if (g.chat.length > 35) g.chat.shift();
    return true;
  }

  return false;
}

// ---------------- 3. EL PUEBLO DUERME ----------------

export interface PuebloInternal {
  kind: 'pueblo';
  phase: 'waiting' | 'night' | 'day' | 'finished';
  dayNumber: number;
  activeSeats: number[];
  roles: PuebloRole[];
  alive: boolean[];
  nightWolfTarget: number | null;
  nightDoctorTarget: number | null;
  nightSeerTarget: number | null;
  seerFindings: { seat: number; role: PuebloRole }[];
  dayVotes: (number | 'skip' | null)[];
  chat: PuebloChatDTO[];
  timeLeft: number;
  lastDawnText: string;
  winnerSide: 'town' | 'wolves' | null;
  rematchVotes: boolean[];
}

export function createInitialPueblo(): PuebloInternal {
  return {
    kind: 'pueblo',
    phase: 'waiting',
    dayNumber: 1,
    activeSeats: [],
    roles: [],
    alive: [],
    nightWolfTarget: null,
    nightDoctorTarget: null,
    nightSeerTarget: null,
    seerFindings: [],
    dayVotes: [],
    chat: [],
    timeLeft: 45,
    lastDawnText: 'Esperando al menos 4 jugadores...',
    winnerSide: null,
    rematchVotes: [],
  };
}

function checkPuebloWin(g: PuebloInternal): 'town' | 'wolves' | null {
  const aliveWolves = g.activeSeats.filter((s) => g.alive[s] && g.roles[s] === 'wolf').length;
  const aliveOthers = g.activeSeats.filter((s) => g.alive[s] && g.roles[s] !== 'wolf').length;
  if (aliveWolves === 0) return 'town';
  if (aliveWolves >= aliveOthers) return 'wolves';
  return null;
}

function enterNightPhase(g: PuebloInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  g.phase = 'night';
  g.nightWolfTarget = null;
  g.nightDoctorTarget = null;
  g.nightSeerTarget = null;
  g.dayVotes.fill(null);
  g.timeLeft = 40;

  ctx.addInterval(() => {
    if (g.phase !== 'night') return;
    g.timeLeft -= 1;
    if (g.timeLeft <= 0) {
      resolveNightPhase(g, ctx);
    }
    ctx.broadcast();
  }, 1000);
}

function enterDayPhase(g: PuebloInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  g.phase = 'day';
  g.dayVotes.fill(null);
  g.timeLeft = 60;

  ctx.addInterval(() => {
    if (g.phase !== 'day') return;
    g.timeLeft -= 1;
    if (g.timeLeft <= 0) {
      resolveDayVotes(g, ctx);
    }
    ctx.broadcast();
  }, 1000);
}

function resolveNightPhase(g: PuebloInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  const victim = g.nightWolfTarget;
  const saved = g.nightDoctorTarget;
  let dawnMsg = 'Amanece tranquilo: nadie murió esta noche.';

  if (victim !== null && victim !== saved && g.alive[victim]) {
    g.alive[victim] = false;
    const roleLabel =
      g.roles[victim] === 'wolf'
        ? 'Lobo'
        : g.roles[victim] === 'seer'
        ? 'Vidente'
        : g.roles[victim] === 'doctor'
        ? 'Médico'
        : 'Aldeano';
    dawnMsg = `Amanece en el pueblo: Jugador ${victim + 1} (${roleLabel}) ha sido devorado.`;
  } else if (victim !== null && victim === saved) {
    dawnMsg = '¡Milagro al amanecer! El Médico protegió al objetivo de los Lobos.';
  }

  g.lastDawnText = dawnMsg;
  g.chat.push({ id: `dawn-${g.dayNumber}`, seat: null, text: dawnMsg, system: true });
  if (g.chat.length > 40) g.chat.shift();

  const win = checkPuebloWin(g);
  if (win) {
    g.phase = 'finished';
    g.winnerSide = win;
    g.lastDawnText =
      win === 'town'
        ? `${dawnMsg} · ¡El Pueblo elimina a los Lobos y gana!`
        : `${dawnMsg} · ¡Los Lobos dominan el pueblo!`;
    return;
  }

  enterDayPhase(g, ctx);
}

function resolveDayVotes(g: PuebloInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  const aliveSeats = g.activeSeats.filter((s) => g.alive[s]);
  const tally = new Map<number | 'skip', number>();
  for (const s of aliveSeats) {
    const v = g.dayVotes[s] ?? 'skip';
    tally.set(v, (tally.get(v) || 0) + 1);
  }
  let bestKey: number | 'skip' = 'skip';
  let bestVal = -1;
  let tie = false;
  for (const [k, cnt] of tally.entries()) {
    if (cnt > bestVal) {
      bestVal = cnt;
      bestKey = k;
      tie = false;
    } else if (cnt === bestVal) {
      tie = true;
    }
  }

  let msg = 'El pueblo no llegó a un acuerdo · Nadie fue linchado.';
  if (!tie && bestKey !== 'skip' && g.alive[bestKey]) {
    g.alive[bestKey] = false;
    const roleLabel =
      g.roles[bestKey] === 'wolf'
        ? 'Lobo'
        : g.roles[bestKey] === 'seer'
        ? 'Vidente'
        : g.roles[bestKey] === 'doctor'
        ? 'Médico'
        : 'Aldeano';
    msg = `El pueblo expulsó a Jugador ${bestKey + 1} (${roleLabel}).`;
  }

  g.lastDawnText = msg;
  g.chat.push({ id: `dusk-${g.dayNumber}`, seat: null, text: msg, system: true });
  if (g.chat.length > 40) g.chat.shift();

  const win = checkPuebloWin(g);
  if (win) {
    g.phase = 'finished';
    g.winnerSide = win;
    g.lastDawnText =
      win === 'town'
        ? `${msg} · ¡Victoria del Pueblo!`
        : `${msg} · ¡Victoria de los Lobos!`;
    return;
  }

  g.dayNumber += 1;
  enterNightPhase(g, ctx);
}

export function startPuebloMatch(g: PuebloInternal, ctx: ExtraRoomCtx): void {
  const activeSeats: number[] = [];
  ctx.seats.forEach((s, idx) => {
    if (s) activeSeats.push(idx);
  });
  const totalSeats = Math.max(10, ctx.seats.length);
  const wolfCount = activeSeats.length >= 6 ? 2 : 1;

  const pool: PuebloRole[] = [];
  for (let i = 0; i < wolfCount; i++) pool.push('wolf');
  pool.push('seer');
  pool.push('doctor');
  while (pool.length < activeSeats.length) pool.push('villager');
  const shuffledRoles = shuffle(pool);

  g.activeSeats = activeSeats;
  g.roles = Array(totalSeats).fill('villager');
  activeSeats.forEach((s, idx) => {
    g.roles[s] = shuffledRoles[idx];
  });
  g.alive = Array.from({ length: totalSeats }, (_, i) => activeSeats.includes(i));
  g.dayNumber = 1;
  g.seerFindings = [];
  g.dayVotes = Array(totalSeats).fill(null);
  g.chat = [{ id: 'p-start', seat: null, text: 'Cae la primera noche sobre la aldea...', system: true }];
  g.winnerSide = null;
  g.rematchVotes = Array(totalSeats).fill(false);
  g.lastDawnText = 'Noche 1 · Los roles especiales actúan en secreto';
  enterNightPhase(g, ctx);
}

export function buildPuebloSnapshot(
  g: PuebloInternal,
  seat: number,
  ctx: ExtraRoomCtx
): RoomGameSnapshot {
  const myRole = g.roles[seat] || 'villager';
  let myNightSubmitted = true;
  if (g.phase === 'night' && g.alive[seat]) {
    if (myRole === 'wolf') myNightSubmitted = g.nightWolfTarget !== null;
    else if (myRole === 'doctor') myNightSubmitted = g.nightDoctorTarget !== null;
    else if (myRole === 'seer') myNightSubmitted = g.nightSeerTarget !== null;
  }

  const state: PuebloPublicState = {
    phase: g.phase,
    dayNumber: g.dayNumber,
    mySeat: seat,
    myRole,
    seerFindings: myRole === 'seer' ? g.seerFindings : [],
    myNightSubmitted,
    timeLeft: g.timeLeft,
    players: g.activeSeats.map((s) => ({
      seat: s,
      connected: Boolean(ctx.seats[s]?.connected),
      alive: Boolean(g.alive[s]),
      revealedRole:
        g.phase === 'finished' || !g.alive[s] || (myRole === 'wolf' && g.roles[s] === 'wolf')
          ? g.roles[s]
          : null,
      votedFor: g.phase === 'day' ? g.dayVotes[s] ?? null : null,
    })),
    chat: g.chat,
    lastDawnText: g.lastDawnText,
    winnerSide: g.winnerSide,
    rematchVotes: g.rematchVotes.filter(Boolean).length,
    myRematchVoted: Boolean(g.rematchVotes[seat]),
  };
  return { gameId: 'pueblo', state };
}

export function handlePuebloMessage(
  g: PuebloInternal,
  seat: number,
  msg: ClientToServerMessage,
  ctx: ExtraRoomCtx
): boolean {
  if (!g.activeSeats.includes(seat) || !g.alive[seat]) return false;

  if (msg.type === 'pueblo:night_action' && g.phase === 'night') {
    if (!g.activeSeats.includes(msg.targetSeat)) return false;
    const role = g.roles[seat];
    if (role === 'wolf') {
      if (!g.alive[msg.targetSeat] || g.roles[msg.targetSeat] === 'wolf') return false;
      g.nightWolfTarget = msg.targetSeat;
    } else if (role === 'doctor') {
      if (!g.alive[msg.targetSeat]) return false;
      g.nightDoctorTarget = msg.targetSeat;
    } else if (role === 'seer') {
      if (!g.alive[msg.targetSeat] || msg.targetSeat === seat) return false;
      g.nightSeerTarget = msg.targetSeat;
      if (!g.seerFindings.some((f) => f.seat === msg.targetSeat)) {
        g.seerFindings.push({ seat: msg.targetSeat, role: g.roles[msg.targetSeat] });
      }
    } else {
      return false;
    }

    const wolfReady =
      !g.activeSeats.some((s) => g.alive[s] && g.roles[s] === 'wolf') || g.nightWolfTarget !== null;
    const docReady =
      !g.activeSeats.some((s) => g.alive[s] && g.roles[s] === 'doctor') || g.nightDoctorTarget !== null;
    const seerReady =
      !g.activeSeats.some((s) => g.alive[s] && g.roles[s] === 'seer') || g.nightSeerTarget !== null;

    if (wolfReady && docReady && seerReady) {
      resolveNightPhase(g, ctx);
    }
    return true;
  }

  if (msg.type === 'pueblo:chat' && g.phase === 'day') {
    const clean = msg.text.trim().slice(0, 120);
    if (!clean) return false;
    g.chat.push({
      id: `pc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      seat,
      text: clean,
    });
    if (g.chat.length > 40) g.chat.shift();
    return true;
  }

  if (msg.type === 'pueblo:vote' && g.phase === 'day') {
    if (msg.targetSeat !== 'skip' && (!g.alive[msg.targetSeat] || !g.activeSeats.includes(msg.targetSeat))) {
      return false;
    }
    g.dayVotes[seat] = msg.targetSeat;
    const aliveSeats = g.activeSeats.filter((s) => g.alive[s]);
    if (aliveSeats.every((s) => g.dayVotes[s] !== null)) {
      resolveDayVotes(g, ctx);
    }
    return true;
  }

  return false;
}
