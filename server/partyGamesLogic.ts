import type {
  ClientToServerMessage,
  ImpostorPublicState,
  PinturilloChatDTO,
  PinturilloPublicState,
  PinturilloStrokeDTO,
  PuebloChatDTO,
  PuebloConfig,
  PuebloPublicState,
  PuebloRole,
  PuebloSeerFinding,
  RoomGameSnapshot,
} from './types.ts';

export interface ExtraRoomCtx {
  seats: ({ connected: boolean; name?: string } | null)[];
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

const PUEBLO_ROLE_LABELS: Record<PuebloRole, string> = {
  wolf: 'Lobo',
  seer: 'Vidente',
  doctor: 'Médico',
  witch: 'Bruja',
  hunter: 'Cazador',
  mayor: 'Alcalde',
  jester: 'Bufón',
  cupid: 'Cupido',
  villager: 'Aldeano',
};

export function getDefaultPuebloConfig(playerCount = 5): PuebloConfig {
  return {
    wolfCount: playerCount >= 6 ? 2 : 1,
    seerCount: 1,
    doctorCount: 1,
    witchCount: 0,
    hunterCount: 0,
    mayorCount: 0,
    jesterCount: 0,
    cupidCount: 0,
    cupidCanSelfLink: true,
    seerMode: 'exact_role',
    doctorCanSelfHeal: true,
    doctorRepeatTarget: true,
    witchHasHeal: true,
    witchHasPoison: true,
    hunterRevenge: true,
    mayorDoubleVote: true,
    revealRoleOnDeath: true,
    nightSeconds: 40,
    daySeconds: 60,
  };
}

export function normalizePuebloConfig(
  raw: Partial<PuebloConfig> | undefined,
  playerCount: number
): PuebloConfig {
  const cap = Math.max(4, Math.min(12, Math.round(playerCount || 5)));
  const maxWolves = Math.max(1, Math.min(4, Math.floor((cap - 1) / 2)));
  const wolfCount = Math.max(1, Math.min(maxWolves, Math.round(raw?.wolfCount ?? (cap >= 6 ? 2 : 1))));
  let seerCount = raw?.seerCount === 0 ? 0 : 1;
  let doctorCount = raw?.doctorCount === 0 ? 0 : 1;
  let witchCount = raw?.witchCount ? 1 : 0;
  let hunterCount = raw?.hunterCount ? 1 : 0;
  let mayorCount = raw?.mayorCount ? 1 : 0;
  let jesterCount = raw?.jesterCount ? 1 : 0;
  let cupidCount = raw?.cupidCount ? 1 : 0;

  let used =
    wolfCount +
    seerCount +
    doctorCount +
    witchCount +
    hunterCount +
    mayorCount +
    jesterCount +
    cupidCount;
  if (used > cap && mayorCount > 0) {
    mayorCount = 0;
    used--;
  }
  if (used > cap && hunterCount > 0) {
    hunterCount = 0;
    used--;
  }
  if (used > cap && jesterCount > 0) {
    jesterCount = 0;
    used--;
  }
  if (used > cap && cupidCount > 0) {
    cupidCount = 0;
    used--;
  }
  if (used > cap && witchCount > 0) {
    witchCount = 0;
    used--;
  }
  if (used > cap && doctorCount > 0) {
    doctorCount = 0;
    used--;
  }
  if (used > cap && seerCount > 0) {
    seerCount = 0;
    used--;
  }

  return {
    wolfCount,
    seerCount,
    doctorCount,
    witchCount,
    hunterCount,
    mayorCount,
    jesterCount,
    cupidCount,
    cupidCanSelfLink: raw?.cupidCanSelfLink !== false,
    seerMode: raw?.seerMode === 'team_only' ? 'team_only' : 'exact_role',
    doctorCanSelfHeal: raw?.doctorCanSelfHeal !== false,
    doctorRepeatTarget: raw?.doctorRepeatTarget !== false,
    witchHasHeal: raw?.witchHasHeal !== false,
    witchHasPoison: raw?.witchHasPoison !== false,
    hunterRevenge: raw?.hunterRevenge !== false,
    mayorDoubleVote: raw?.mayorDoubleVote !== false,
    revealRoleOnDeath: raw?.revealRoleOnDeath !== false,
    nightSeconds: Math.max(15, Math.min(120, Math.round(raw?.nightSeconds ?? 40))),
    daySeconds: Math.max(20, Math.min(180, Math.round(raw?.daySeconds ?? 60))),
  };
}

export interface PuebloInternal {
  kind: 'pueblo';
  phase: 'waiting' | 'night' | 'day' | 'hunter_revenge' | 'finished';
  dayNumber: number;
  activeSeats: number[];
  seatNames: string[];
  roles: PuebloRole[];
  alive: boolean[];
  lovers: [number, number] | null;
  nightCupidDone: boolean;
  config: PuebloConfig;
  hasCustomConfig: boolean;
  nightWolfVotes: Record<number, number>;
  nightDoctorTarget: number | null;
  lastDoctorTarget: number | null;
  nightSeerDone: Record<number, boolean>;
  nightWitchDone: boolean;
  nightWitchHeal: boolean;
  nightWitchPoisonTarget: number | null;
  witchHealRemaining: boolean;
  witchPoisonRemaining: boolean;
  pendingHunterSeat: number | null;
  hunterResumeTo: 'day' | 'night' | null;
  hunterReason: string | null;
  seerFindings: PuebloSeerFinding[];
  dayVotes: (number | 'skip' | null)[];
  chat: PuebloChatDTO[];
  timeLeft: number;
  lastDawnText: string;
  winnerSide: 'town' | 'wolves' | 'jester' | 'lovers' | null;
  rematchVotes: boolean[];
}

export function createInitialPueblo(): PuebloInternal {
  return {
    kind: 'pueblo',
    phase: 'waiting',
    dayNumber: 1,
    activeSeats: [],
    seatNames: [],
    roles: [],
    alive: [],
    lovers: null,
    nightCupidDone: false,
    config: getDefaultPuebloConfig(5),
    hasCustomConfig: false,
    nightWolfVotes: {},
    nightDoctorTarget: null,
    lastDoctorTarget: null,
    nightSeerDone: {},
    nightWitchDone: false,
    nightWitchHeal: false,
    nightWitchPoisonTarget: null,
    witchHealRemaining: true,
    witchPoisonRemaining: true,
    pendingHunterSeat: null,
    hunterResumeTo: null,
    hunterReason: null,
    seerFindings: [],
    dayVotes: [],
    chat: [],
    timeLeft: 40,
    lastDawnText: 'Esperando al menos 4 jugadores...',
    winnerSide: null,
    rematchVotes: [],
  };
}

function getPuebloSeatName(g: PuebloInternal, seat: number, ctx?: ExtraRoomCtx): string {
  return ctx?.seats?.[seat]?.name || g.seatNames[seat] || `Jugador ${seat + 1}`;
}

function formatPuebloVictim(g: PuebloInternal, seat: number, ctx?: ExtraRoomCtx): string {
  const name = getPuebloSeatName(g, seat, ctx);
  if (g.config.revealRoleOnDeath) {
    return `${name} (${PUEBLO_ROLE_LABELS[g.roles[seat]]})`;
  }
  return `${name} (rol oculto)`;
}

function applyPuebloKill(
  g: PuebloInternal,
  targetSeat: number,
  deaths: number[],
  heartbreakNotes: string[],
  ctx?: ExtraRoomCtx
): void {
  if (!g.alive[targetSeat]) return;
  g.alive[targetSeat] = false;
  if (!deaths.includes(targetSeat)) deaths.push(targetSeat);

  if (g.lovers && (g.lovers[0] === targetSeat || g.lovers[1] === targetSeat)) {
    const partner = g.lovers[0] === targetSeat ? g.lovers[1] : g.lovers[0];
    if (g.alive[partner]) {
      g.alive[partner] = false;
      if (!deaths.includes(partner)) deaths.push(partner);
      heartbreakNotes.push(
        `💔 ${formatPuebloVictim(g, partner, ctx)} murió de pena por ${getPuebloSeatName(g, targetSeat, ctx)}`
      );
    }
  }
}

function checkPuebloWin(g: PuebloInternal): 'town' | 'wolves' | 'lovers' | null {
  const aliveSeats = g.activeSeats.filter((s) => g.alive[s]);
  if (
    g.lovers &&
    g.alive[g.lovers[0]] &&
    g.alive[g.lovers[1]] &&
    aliveSeats.length === 2
  ) {
    return 'lovers';
  }
  const aliveWolves = aliveSeats.filter((s) => g.roles[s] === 'wolf').length;
  const aliveOthers = aliveSeats.filter((s) => g.roles[s] !== 'wolf').length;
  if (aliveWolves === 0) return 'town';
  if (aliveWolves >= aliveOthers) return 'wolves';
  return null;
}

function finishPuebloMatch(
  g: PuebloInternal,
  win: 'town' | 'wolves' | 'jester' | 'lovers',
  prefixMsg: string
): void {
  g.phase = 'finished';
  g.winnerSide = win;
  g.pendingHunterSeat = null;
  if (win === 'jester') {
    g.lastDawnText = `${prefixMsg} · ¡El Bufón engañó a la aldea y gana en solitario!`;
  } else if (win === 'lovers') {
    g.lastDawnText = `${prefixMsg} · ¡Los Enamorados sobreviven juntos y ganan la partida!`;
  } else if (win === 'town') {
    g.lastDawnText = `${prefixMsg} · ¡El Pueblo elimina a los Lobos y gana!`;
  } else {
    g.lastDawnText = `${prefixMsg} · ¡Los Lobos dominan el pueblo!`;
  }
}

function enterNightPhase(g: PuebloInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  g.phase = 'night';
  g.nightWolfVotes = {};
  g.nightDoctorTarget = null;
  g.nightSeerDone = {};
  g.nightWitchDone = false;
  g.nightWitchHeal = false;
  g.nightWitchPoisonTarget = null;
  g.nightCupidDone = g.dayNumber > 1;
  g.pendingHunterSeat = null;
  g.hunterResumeTo = null;
  g.hunterReason = null;
  g.dayVotes.fill(null);
  g.timeLeft = g.config.nightSeconds;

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
  g.pendingHunterSeat = null;
  g.hunterResumeTo = null;
  g.hunterReason = null;
  g.dayVotes.fill(null);
  g.timeLeft = g.config.daySeconds;

  ctx.addInterval(() => {
    if (g.phase !== 'day') return;
    g.timeLeft -= 1;
    if (g.timeLeft <= 0) {
      resolveDayVotes(g, ctx);
    }
    ctx.broadcast();
  }, 1000);
}

function enterHunterRevengePhase(
  g: PuebloInternal,
  hunterSeat: number,
  resumeTo: 'day' | 'night',
  reason: string,
  ctx: ExtraRoomCtx
): void {
  ctx.clearLoops();
  g.phase = 'hunter_revenge';
  g.pendingHunterSeat = hunterSeat;
  g.hunterResumeTo = resumeTo;
  g.hunterReason = reason;
  g.timeLeft = 20;

  ctx.addInterval(() => {
    if (g.phase !== 'hunter_revenge') return;
    g.timeLeft -= 1;
    if (g.timeLeft <= 0) {
      resolveHunterShot(g, 'skip', ctx);
    }
    ctx.broadcast();
  }, 1000);
}

function resolveHunterShot(
  g: PuebloInternal,
  targetSeat: number | 'skip',
  ctx: ExtraRoomCtx
): void {
  ctx.clearLoops();
  const hunterSeat = g.pendingHunterSeat;
  const resumeTo = g.hunterResumeTo || 'day';
  const hunterName = getPuebloSeatName(g, hunterSeat ?? 0, ctx);
  let msg = `${hunterName} (Cazador) cayó sin disparar.`;

  if (
    targetSeat !== 'skip' &&
    g.activeSeats.includes(targetSeat) &&
    g.alive[targetSeat]
  ) {
    const shotDeaths: number[] = [];
    const heartbreakNotes: string[] = [];
    applyPuebloKill(g, targetSeat, shotDeaths, heartbreakNotes, ctx);
    msg = `¡Último disparo del Cazador! ${formatPuebloVictim(g, targetSeat, ctx)} ha caído.`;
    if (heartbreakNotes.length > 0) {
      msg = `${msg} ${heartbreakNotes.join(' ')}`;
    }
  }

  g.pendingHunterSeat = null;
  g.hunterResumeTo = null;
  g.hunterReason = null;
  g.lastDawnText = msg;
  g.chat.push({ id: `hunt-${Date.now()}`, seat: null, text: msg, system: true });
  if (g.chat.length > 40) g.chat.shift();

  const win = checkPuebloWin(g);
  if (win) {
    finishPuebloMatch(g, win, msg);
    return;
  }

  if (resumeTo === 'night') {
    g.dayNumber += 1;
    enterNightPhase(g, ctx);
  } else {
    enterDayPhase(g, ctx);
  }
}

function pickWolfNightTarget(votes: Record<number, number>): number | null {
  const counts = new Map<number, number>();
  let chosen: number | null = null;
  let best = 0;
  for (const target of Object.values(votes)) {
    const next = (counts.get(target) || 0) + 1;
    counts.set(target, next);
    if (next >= best) {
      best = next;
      chosen = target;
    }
  }
  return chosen;
}

function resolveNightPhase(g: PuebloInternal, ctx: ExtraRoomCtx): void {
  ctx.clearLoops();
  const wolfTarget = pickWolfNightTarget(g.nightWolfVotes);
  const doctorSaved = wolfTarget !== null && wolfTarget === g.nightDoctorTarget;
  const witchSaved =
    wolfTarget !== null &&
    !doctorSaved &&
    g.nightWitchHeal &&
    g.witchHealRemaining;

  if (g.nightWitchHeal && g.witchHealRemaining && wolfTarget !== null) {
    g.witchHealRemaining = false;
  }

  const deaths: number[] = [];
  const heartbreakNotes: string[] = [];
  if (wolfTarget !== null && !doctorSaved && !witchSaved && g.alive[wolfTarget]) {
    applyPuebloKill(g, wolfTarget, deaths, heartbreakNotes, ctx);
  }

  if (
    g.nightWitchPoisonTarget !== null &&
    g.witchPoisonRemaining &&
    g.alive[g.nightWitchPoisonTarget]
  ) {
    g.witchPoisonRemaining = false;
    applyPuebloKill(g, g.nightWitchPoisonTarget, deaths, heartbreakNotes, ctx);
  }

  g.lastDoctorTarget = g.nightDoctorTarget;

  let dawnMsg = 'Amanece tranquilo: nadie murió esta noche.';
  if (deaths.length > 0) {
    dawnMsg = `Amanece en el pueblo: ${deaths
      .map((s) => formatPuebloVictim(g, s, ctx))
      .join(' y ')} ${deaths.length === 1 ? 'ha muerto' : 'han muerto'} esta noche.`;
  } else if (doctorSaved) {
    dawnMsg = '¡Milagro al amanecer! El Médico protegió al objetivo de los Lobos.';
  } else if (witchSaved) {
    dawnMsg = '¡Poción salvadora! La Bruja evitó la muerte esta noche.';
  }

  g.lastDawnText = dawnMsg;
  g.chat.push({ id: `dawn-${g.dayNumber}`, seat: null, text: dawnMsg, system: true });
  if (g.chat.length > 40) g.chat.shift();

  if (g.config.hunterRevenge) {
    const deadHunter = deaths.find((s) => g.roles[s] === 'hunter');
    if (deadHunter !== undefined) {
      enterHunterRevengePhase(
        g,
        deadHunter,
        'day',
        `${dawnMsg} · El Cazador elige un último objetivo.`,
        ctx
      );
      return;
    }
  }

  const win = checkPuebloWin(g);
  if (win) {
    finishPuebloMatch(g, win, dawnMsg);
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
    const weight = g.roles[s] === 'mayor' && g.config.mayorDoubleVote ? 2 : 1;
    tally.set(v, (tally.get(v) || 0) + weight);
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
  let killedHunter: number | null = null;
  if (!tie && bestKey !== 'skip' && g.alive[bestKey]) {
    if (g.roles[bestKey] === 'jester') {
      g.alive[bestKey] = false;
      const jesterDeaths: number[] = [bestKey];
      const hbNotes: string[] = [];
      if (g.lovers && (g.lovers[0] === bestKey || g.lovers[1] === bestKey)) {
        const partner = g.lovers[0] === bestKey ? g.lovers[1] : g.lovers[0];
        if (g.alive[partner]) {
          g.alive[partner] = false;
          jesterDeaths.push(partner);
          hbNotes.push(`💔 ${getPuebloSeatName(g, partner, ctx)} murió de pena.`);
        }
      }
      msg = `El pueblo linchó a ${getPuebloSeatName(g, bestKey, ctx)} (Bufón).${
        hbNotes.length ? ` ${hbNotes.join(' ')}` : ''
      }`;
      g.chat.push({ id: `dusk-${g.dayNumber}`, seat: null, text: msg, system: true });
      if (g.chat.length > 40) g.chat.shift();
      finishPuebloMatch(g, 'jester', msg);
      return;
    }

    const dayDeaths: number[] = [];
    const heartbreakNotes: string[] = [];
    applyPuebloKill(g, bestKey, dayDeaths, heartbreakNotes, ctx);
    msg = `El pueblo expulsó a ${formatPuebloVictim(g, bestKey, ctx)}.`;
    if (heartbreakNotes.length > 0) {
      msg = `${msg} ${heartbreakNotes.join(' ')}`;
    }
    if (g.config.hunterRevenge) {
      const deadHunter = dayDeaths.find((s) => g.roles[s] === 'hunter');
      if (deadHunter !== undefined) killedHunter = deadHunter;
    }
  }

  g.lastDawnText = msg;
  g.chat.push({ id: `dusk-${g.dayNumber}`, seat: null, text: msg, system: true });
  if (g.chat.length > 40) g.chat.shift();

  if (killedHunter !== null) {
    enterHunterRevengePhase(
      g,
      killedHunter,
      'night',
      `${msg} · El Cazador puede disparar antes de irse.`,
      ctx
    );
    return;
  }

  const win = checkPuebloWin(g);
  if (win) {
    finishPuebloMatch(g, win, msg);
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
  const totalSeats = Math.max(12, ctx.seats.length);

  const effectiveCfg = normalizePuebloConfig(
    g.hasCustomConfig
      ? g.config
      : { ...g.config, wolfCount: activeSeats.length >= 6 ? 2 : 1 },
    activeSeats.length
  );
  g.config = effectiveCfg;

  const pool: PuebloRole[] = [];
  for (let i = 0; i < effectiveCfg.wolfCount; i++) pool.push('wolf');
  for (let i = 0; i < effectiveCfg.seerCount; i++) pool.push('seer');
  for (let i = 0; i < effectiveCfg.doctorCount; i++) pool.push('doctor');
  for (let i = 0; i < effectiveCfg.witchCount; i++) pool.push('witch');
  for (let i = 0; i < effectiveCfg.hunterCount; i++) pool.push('hunter');
  for (let i = 0; i < effectiveCfg.mayorCount; i++) pool.push('mayor');
  for (let i = 0; i < effectiveCfg.jesterCount; i++) pool.push('jester');
  for (let i = 0; i < effectiveCfg.cupidCount; i++) pool.push('cupid');
  while (pool.length < activeSeats.length) pool.push('villager');
  const shuffledRoles = shuffle(pool);

  g.activeSeats = activeSeats;
  g.seatNames = Array.from(
    { length: totalSeats },
    (_, i) => ctx.seats[i]?.name || `Jugador ${i + 1}`
  );
  g.roles = Array(totalSeats).fill('villager');
  activeSeats.forEach((s, idx) => {
    g.roles[s] = shuffledRoles[idx];
  });
  g.alive = Array.from({ length: totalSeats }, (_, i) => activeSeats.includes(i));
  g.lovers = null;
  g.nightCupidDone = false;
  g.dayNumber = 1;
  g.seerFindings = [];
  g.lastDoctorTarget = null;
  g.witchHealRemaining = effectiveCfg.witchCount > 0 && effectiveCfg.witchHasHeal;
  g.witchPoisonRemaining = effectiveCfg.witchCount > 0 && effectiveCfg.witchHasPoison;
  g.pendingHunterSeat = null;
  g.hunterResumeTo = null;
  g.hunterReason = null;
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
  const hostIdx = ctx.seats.findIndex((s) => Boolean(s));
  const hostSeat = hostIdx >= 0 ? hostIdx : 0;

  let myNightSubmitted = true;
  if (g.phase === 'night' && g.alive[seat]) {
    if (myRole === 'wolf') myNightSubmitted = g.nightWolfVotes[seat] !== undefined;
    else if (myRole === 'doctor') myNightSubmitted = g.nightDoctorTarget !== null;
    else if (myRole === 'seer') myNightSubmitted = Boolean(g.nightSeerDone[seat]);
    else if (myRole === 'witch') myNightSubmitted = g.nightWitchDone;
    else if (myRole === 'cupid') myNightSubmitted = g.dayNumber > 1 || g.nightCupidDone;
  }

  const isLover = Boolean(g.lovers && (g.lovers[0] === seat || g.lovers[1] === seat));
  const myLoverSeat =
    isLover && g.lovers ? (g.lovers[0] === seat ? g.lovers[1] : g.lovers[0]) : null;
  const myLoverName = myLoverSeat !== null ? getPuebloSeatName(g, myLoverSeat, ctx) : null;
  const canSeeLovers =
    g.lovers !== null && (g.phase === 'finished' || myRole === 'cupid' || isLover);

  const state: PuebloPublicState = {
    phase: g.phase,
    dayNumber: g.dayNumber,
    mySeat: seat,
    hostSeat,
    myRole,
    myLoverSeat,
    myLoverName,
    loversSeats: canSeeLovers ? g.lovers : null,
    config: g.config,
    seerFindings: myRole === 'seer' ? g.seerFindings : [],
    myNightSubmitted,
    lastDoctorTarget: myRole === 'doctor' ? g.lastDoctorTarget : null,
    witchHealRemaining: myRole === 'witch' ? g.witchHealRemaining : false,
    witchPoisonRemaining: myRole === 'witch' ? g.witchPoisonRemaining : false,
    pendingHunterSeat: g.pendingHunterSeat,
    hunterReason: g.hunterReason,
    timeLeft: g.timeLeft,
    players: g.activeSeats.map((s) => ({
      seat: s,
      name: getPuebloSeatName(g, s, ctx),
      connected: Boolean(ctx.seats[s]?.connected),
      alive: Boolean(g.alive[s]),
      revealedRole:
        g.phase === 'finished' ||
        (!g.alive[s] && g.config.revealRoleOnDeath) ||
        (myRole === 'wolf' && g.roles[s] === 'wolf')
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
  const hostIdx = ctx.seats.findIndex((s) => Boolean(s));
  const hostSeat = hostIdx >= 0 ? hostIdx : 0;

  if (msg.type === 'pueblo:set_config') {
    if (g.phase !== 'waiting' || seat !== hostSeat) return false;
    const connectedCount = ctx.seats.filter(Boolean).length;
    g.config = normalizePuebloConfig(
      { ...g.config, ...msg.config },
      Math.max(12, connectedCount)
    );
    g.hasCustomConfig = true;
    ctx.broadcast();
    return true;
  }

  if (msg.type === 'pueblo:hunter_shoot' && g.phase === 'hunter_revenge') {
    if (seat !== g.pendingHunterSeat) return false;
    if (
      msg.targetSeat !== 'skip' &&
      (!g.activeSeats.includes(msg.targetSeat) || !g.alive[msg.targetSeat])
    ) {
      return false;
    }
    resolveHunterShot(g, msg.targetSeat, ctx);
    ctx.broadcast();
    return true;
  }

  if (!g.activeSeats.includes(seat) || !g.alive[seat]) return false;

  if (msg.type === 'pueblo:night_action' && g.phase === 'night') {
    const role = g.roles[seat];
    if (role === 'wolf') {
      const target = msg.targetSeat;
      if (target === undefined || !g.activeSeats.includes(target) || !g.alive[target] || g.roles[target] === 'wolf') {
        return false;
      }
      g.nightWolfVotes[seat] = target;
    } else if (role === 'doctor') {
      const target = msg.targetSeat;
      if (target === undefined || !g.activeSeats.includes(target) || !g.alive[target]) return false;
      if (!g.config.doctorCanSelfHeal && target === seat) return false;
      if (!g.config.doctorRepeatTarget && g.lastDoctorTarget === target) return false;
      g.nightDoctorTarget = target;
    } else if (role === 'seer') {
      const target = msg.targetSeat;
      if (target === undefined || !g.activeSeats.includes(target) || !g.alive[target] || target === seat) {
        return false;
      }
      g.nightSeerDone[seat] = true;
      if (!g.seerFindings.some((f) => f.seat === target)) {
        const targetRole = g.roles[target];
        const isWolf = targetRole === 'wolf';
        const resultLabel =
          g.config.seerMode === 'team_only'
            ? isWolf
              ? 'Lobo'
              : targetRole === 'jester'
              ? 'Independiente'
              : 'Pueblo'
            : PUEBLO_ROLE_LABELS[targetRole];
        g.seerFindings.push({ seat: target, resultLabel, isWolf });
      }
    } else if (role === 'witch') {
      const wantHeal = Boolean(msg.witchHeal) && g.witchHealRemaining;
      const poisonTarget =
        typeof msg.witchPoisonSeat === 'number' &&
        g.witchPoisonRemaining &&
        msg.witchPoisonSeat !== seat &&
        g.activeSeats.includes(msg.witchPoisonSeat) &&
        g.alive[msg.witchPoisonSeat]
          ? msg.witchPoisonSeat
          : null;
      g.nightWitchHeal = wantHeal;
      g.nightWitchPoisonTarget = poisonTarget;
      g.nightWitchDone = true;
    } else if (role === 'cupid' && g.dayNumber === 1 && !g.nightCupidDone) {
      const pair = msg.cupidTargets;
      if (!Array.isArray(pair) || pair.length !== 2) return false;
      const [a, b] = pair;
      if (
        a === b ||
        !g.activeSeats.includes(a) ||
        !g.activeSeats.includes(b) ||
        !g.alive[a] ||
        !g.alive[b]
      ) {
        return false;
      }
      if (!g.config.cupidCanSelfLink && (a === seat || b === seat)) {
        ctx.sendError(seat, 'En esta configuración Cupido no puede autoenlazarse.');
        return false;
      }
      g.lovers = [a, b];
      g.nightCupidDone = true;
    } else {
      return false;
    }

    const aliveWolves = g.activeSeats.filter((s) => g.alive[s] && g.roles[s] === 'wolf');
    const wolvesReady = aliveWolves.every((s) => g.nightWolfVotes[s] !== undefined);
    const docReady =
      !g.activeSeats.some((s) => g.alive[s] && g.roles[s] === 'doctor') || g.nightDoctorTarget !== null;
    const aliveSeers = g.activeSeats.filter((s) => g.alive[s] && g.roles[s] === 'seer');
    const seerReady = aliveSeers.every((s) => Boolean(g.nightSeerDone[s]));
    const witchReady =
      !g.activeSeats.some((s) => g.alive[s] && g.roles[s] === 'witch') || g.nightWitchDone;
    const cupidReady =
      g.dayNumber > 1 ||
      !g.activeSeats.some((s) => g.alive[s] && g.roles[s] === 'cupid') ||
      g.nightCupidDone;

    if (wolvesReady && docReady && seerReady && witchReady && cupidReady) {
      resolveNightPhase(g, ctx);
    }
    ctx.broadcast();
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
    ctx.broadcast();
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
    ctx.broadcast();
    return true;
  }

  return false;
}

export function handlePuebloPlayerDrop(
  g: PuebloInternal,
  droppedSeat: number,
  ctx: ExtraRoomCtx
): void {
  if (g.phase === 'finished' || g.phase === 'waiting') return;
  const dropDeaths: number[] = [];
  const hbNotes: string[] = [];
  applyPuebloKill(g, droppedSeat, dropDeaths, hbNotes, ctx);
  if (g.phase === 'hunter_revenge' && g.pendingHunterSeat === droppedSeat) {
    resolveHunterShot(g, 'skip', ctx);
    return;
  }
  const win = checkPuebloWin(g);
  if (win) {
    ctx.clearLoops();
    const dropName = getPuebloSeatName(g, droppedSeat, ctx);
    finishPuebloMatch(
      g,
      win,
      `${dropName} abandonó la partida.${hbNotes.length ? ` ${hbNotes.join(' ')}` : ''}`
    );
  }
}
