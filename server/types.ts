import type {
  ExtraClientMessage,
  ExtraOnlineGameId,
  ExtraRoomSnapshot,
} from './extraTypes.ts';

export * from './extraTypes.ts';

export type OnlineGameId =
  | 'blackjack'
  | 'brisca'
  | 'pong'
  | 'wordChain'
  | 'tictactoe'
  | 'connect4'
  | 'battleship'
  | 'scrabble'
  | 'virus'
  | 'parchis'
  | ExtraOnlineGameId;

export type SeatIndex = number;

export interface BJCard {
  suit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  rank: 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
}

export interface BJSeatPublicState {
  seat: SeatIndex;
  connected: boolean;
  bet: number;
  betReady: boolean;
  cards: BJCard[];
  total: number;
  isSoft: boolean;
  stood: boolean;
  doubled: boolean;
  busted: boolean;
  isBlackjack: boolean;
  outcome: string | null;
  returned: number;
  netDelta: number;
  nextRoundReady: boolean;
}

export interface BlackjackPublicState {
  roundId: number;
  phase: 'waiting_players' | 'betting' | 'playing' | 'settled';
  turnSeat: SeatIndex | null;
  deckRemaining: number;
  dealerCards: BJCard[];
  dealerHoleHidden: boolean;
  dealerTotal: number;
  seats: [BJSeatPublicState, BJSeatPublicState];
  statusText: string;
}

export type SpanishSuit = 'oros' | 'copas' | 'espadas' | 'bastos';

export interface BriscaCardDTO {
  id: string;
  suit: SpanishSuit;
  rank: number;
}

export interface BriscaPublicState {
  phase: 'waiting' | 'playing' | 'resolving' | 'finished';
  mySeat: SeatIndex;
  myHand: BriscaCardDTO[];
  opponentCount: number;
  myPlayed: BriscaCardDTO | null;
  opponentPlayed: BriscaCardDTO | null;
  trumpCard: BriscaCardDTO | null;
  trumpSuit: SpanishSuit;
  trumpTaken: boolean;
  deckCount: number;
  myPoints: number;
  opponentPoints: number;
  myTricks: number;
  opponentTricks: number;
  isMyTurn: boolean;
  trickLeaderIsMe: boolean;
  sweepWinner: 'me' | 'opponent' | null;
  canSwapRank: 7 | 2 | null;
  statusText: string;
  winner: 'me' | 'opponent' | 'draw' | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

export interface PongPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  paused: boolean;
  leftY: number;
  rightY: number;
  ballX: number;
  ballY: number;
  ballVX: number;
  ballVY: number;
  speedMult: number;
  leftScore: number;
  rightScore: number;
  winner: 'left' | 'right' | null;
  sfx: 'hit' | 'wall' | 'score_left' | 'score_right' | 'win' | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

export interface WordChainEntryDTO {
  word: string;
  bySeat: SeatIndex | 'seed';
  linkLen: number;
}

export interface WordChainPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  chain: WordChainEntryDTO[];
  turnSeat: SeatIndex;
  timeLeft: number;
  targetPrefix: string;
  targetLen: number;
  winnerSeat: SeatIndex | null;
  endReason: 'timeout' | 'no_words' | 'opponent_left' | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// ---------------- TIC TAC TOE ----------------
export interface TicTacToePublicState {
  phase: 'waiting' | 'playing' | 'finished';
  board: (0 | 1 | null)[];
  turnSeat: SeatIndex;
  winnerSeat: SeatIndex | 'draw' | null;
  winLine: number[] | null;
  scores: [number, number];
  rematchVotes: number;
  myRematchVoted: boolean;
}

// ---------------- CONNECT 4 ----------------
export interface Connect4PublicState {
  phase: 'waiting' | 'playing' | 'finished';
  board: (0 | 1 | null)[][]; // 6 rows x 7 cols
  turnSeat: SeatIndex;
  lastMove: { row: number; col: number } | null;
  winnerSeat: SeatIndex | 'draw' | null;
  winCells: [number, number][] | null;
  scores: [number, number];
  rematchVotes: number;
  myRematchVoted: boolean;
}

// ---------------- BATTLESHIP (HUNDE LA FLOTA) ----------------
export interface BattleshipShipDTO {
  id: string;
  name: string;
  size: number;
  cells: [number, number][]; // [r, c]
  sunk: boolean;
}

export type BattleshipShotMark = 'miss' | 'hit' | 'sunk';

export interface BattleshipPublicState {
  phase: 'waiting' | 'setup' | 'playing' | 'finished';
  myShips: BattleshipShipDTO[];
  myReady: boolean;
  opponentReady: boolean;
  incomingShots: Record<string, 'miss' | 'hit'>; // "r,c" -> result on my board
  myShots: Record<string, BattleshipShotMark>; // "r,c" -> result on opponent board
  opponentSunkShips: BattleshipShipDTO[];
  turnSeat: SeatIndex;
  winnerSeat: SeatIndex | null;
  statusText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// ---------------- SCRABBLE ----------------
export interface ScrabbleTileDTO {
  id: string;
  letter: string; // 'A'..'Z','Ñ' or '*' for blank
  points: number;
  assignedLetter?: string;
}

export interface ScrabblePlacedTileDTO {
  row: number;
  col: number;
  tile: ScrabbleTileDTO;
  bySeat: SeatIndex;
}

export interface ScrabblePlacementInput {
  row: number;
  col: number;
  tileId: string;
  assignedLetter?: string;
}

export interface ScrabblePublicState {
  phase: 'waiting' | 'playing' | 'finished';
  board: (ScrabblePlacedTileDTO | null)[][]; // 15x15
  myRack: ScrabbleTileDTO[];
  opponentRackCount: number;
  bagCount: number;
  scores: [number, number];
  turnSeat: SeatIndex;
  consecutivePasses: number;
  lastWordSummary: string | null;
  winnerSeat: SeatIndex | 'draw' | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// ---------------- VIRUS! ----------------
export type VirusColor = 'red' | 'green' | 'blue' | 'yellow' | 'multi';
export type VirusCardKind = 'organ' | 'virus' | 'medicine' | 'treatment';
export type VirusTreatmentId = 'transplant' | 'thief' | 'contagion' | 'latex' | 'medical_error';

export interface VirusCardDTO {
  id: string;
  kind: VirusCardKind;
  color: VirusColor;
  treatment?: VirusTreatmentId;
  title: string;
}

export interface VirusOrganSlotDTO {
  slotId: string;
  organ: VirusCardDTO;
  modifiers: VirusCardDTO[]; // viruses or medicines attached
}

export interface VirusPlayerPublicDTO {
  seat: SeatIndex;
  active: boolean;
  connected: boolean;
  handCount: number;
  body: VirusOrganSlotDTO[];
}

export type VirusActionPayload =
  | { mode: 'discard'; cardIds: string[] }
  | { mode: 'play_organ'; cardId: string }
  | { mode: 'play_modifier'; cardId: string; targetSeat: SeatIndex; targetSlotId: string }
  | {
      mode: 'play_treatment';
      cardId: string;
      sourceSeat?: SeatIndex;
      targetSeat?: SeatIndex;
      ownSlotId?: string;
      rivalSlotId?: string;
      moves?: { fromOwnSlotId: string; toRivalSeat?: SeatIndex; toRivalSlotId: string }[];
    };

export interface VirusPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  myHand: VirusCardDTO[];
  players: VirusPlayerPublicDTO[];
  deckCount: number;
  discardTop: VirusCardDTO | null;
  turnSeat: SeatIndex;
  winnerSeat: SeatIndex | null;
  lastActionText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// ---------------- PARCHÍS (2-4 PLAYERS) ----------------
export type ParchisColor = 'red' | 'green' | 'yellow' | 'blue';

export interface ParchisPieceDTO {
  id: number; // 0..3
  // -1 = home base; 0..67 = main 68-track; 100..106 = home stretch 1..7; 107 = goal/meta
  pos: number;
}

export interface ParchisPlayerDTO {
  seat: SeatIndex;
  active: boolean;
  connected: boolean;
  color: ParchisColor;
  pieces: [ParchisPieceDTO, ParchisPieceDTO, ParchisPieceDTO, ParchisPieceDTO];
  finishedCount: number;
}

export interface ParchisPublicState {
  phase: 'waiting' | 'rolling' | 'moving' | 'finished';
  players: ParchisPlayerDTO[];
  turnSeat: SeatIndex;
  dice: number | null;
  effectiveSteps: number; // 7 if rolled 6 with all 4 pieces out, else dice / bonus
  bonusSteps: number; // 20 on capture, 10 on goal
  consecutiveSixes: number;
  movablePieceIds: number[];
  winnerSeat: SeatIndex | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

export type RoomGameSnapshot =
  | { gameId: 'blackjack'; state: BlackjackPublicState }
  | { gameId: 'brisca'; state: BriscaPublicState }
  | { gameId: 'pong'; state: PongPublicState }
  | { gameId: 'wordChain'; state: WordChainPublicState }
  | { gameId: 'tictactoe'; state: TicTacToePublicState }
  | { gameId: 'connect4'; state: Connect4PublicState }
  | { gameId: 'battleship'; state: BattleshipPublicState }
  | { gameId: 'scrabble'; state: ScrabblePublicState }
  | { gameId: 'virus'; state: VirusPublicState }
  | { gameId: 'parchis'; state: ParchisPublicState }
  | ExtraRoomSnapshot;

export interface RoomTurnTimerDTO {
  turnSeat: number | null;
  remainingSec: number;
  totalSec: number;
  missedTurns: number[];
  maxMissed: 2;
}

export interface RoomPublicPayload {
  roomCode: string;
  gameId: OnlineGameId;
  mySeat: SeatIndex;
  playerCount: number;
  minPlayers: number;
  maxPlayers: number;
  canStart: boolean;
  connectedSeats: boolean[];
  seatNames?: (string | null)[];
  opponentConnected: boolean;
  notice: string | null;
  turnTimer?: RoomTurnTimerDTO | null;
  snapshot: RoomGameSnapshot;
}

export type ClientToServerMessage =
  | { type: 'room:create'; gameId: OnlineGameId; clientId: string; playerName?: string }
  | { type: 'room:join'; gameId: OnlineGameId; roomCode: string; clientId: string; playerName?: string }
  | { type: 'room:set_name'; playerName: string }
  | { type: 'room:start' }
  | { type: 'room:leave' }
  | { type: 'room:rematch' }
  | { type: 'bj:ready'; bet: number }
  | { type: 'bj:unready' }
  | { type: 'bj:action'; action: 'hit' | 'stand' | 'double' }
  | { type: 'bj:next_round' }
  | { type: 'brisca:play'; cardId: string }
  | { type: 'brisca:swap' }
  | { type: 'pong:paddle'; y: number }
  | { type: 'pong:pause' }
  | { type: 'wordchain:submit'; word: string }
  | { type: 'ttt:move'; cell: number }
  | { type: 'c4:drop'; col: number }
  | { type: 'bs:place'; ships: { id: string; name: string; size: number; cells: [number, number][] }[] }
  | { type: 'bs:fire'; row: number; col: number }
  | { type: 'scrabble:play'; placements: ScrabblePlacementInput[] }
  | { type: 'scrabble:swap'; tileIds: string[] }
  | { type: 'scrabble:pass' }
  | { type: 'virus:action'; payload: VirusActionPayload }
  | { type: 'parchis:roll' }
  | { type: 'parchis:move'; pieceId: number }
  | ExtraClientMessage;

export type ServerToClientMessage =
  | { type: 'room:state'; payload: RoomPublicPayload }
  | { type: 'room:error'; message: string; code?: 'FULL' | 'NOT_FOUND' | 'WRONG_GAME' | 'INVALID' }
  | { type: 'room:left' }
  | { type: 'wordchain:error'; message: string }
  | { type: 'game:error'; message: string };
