// Shared DTOs and WebSocket message contracts for the 13 additional online multiplayer games

export type ExtraOnlineGameId =
  | 'impostor'
  | 'pinturillo'
  | 'yahtzee'
  | 'pueblo'
  | 'domino'
  | 'presidente'
  | 'mentiroso'
  | 'uno'
  | 'ronda'
  | 'chinchon'
  | 'poker'
  | 'monopoly'
  | 'catan'
  | 'memory'
  | 'checkers'
  | 'chess'
  | 'roulette'
  | 'bingo'
  | 'cluedo'
  | 'billiards'
  | 'rummy'
  | 'humanidad';

// 1. EL IMPOSTOR / EL ESPÍA (3-8P)
export interface ImpostorPlayerDTO {
  seat: number;
  connected: boolean;
  alive: boolean;
  clue: string | null;
  votedFor: number | 'skip' | null;
  hasVoted: boolean;
}

export interface ImpostorPublicState {
  phase: 'waiting' | 'clues' | 'voting' | 'impostor_guess' | 'finished';
  round: number;
  mySeat: number;
  myRole: 'citizen' | 'impostor';
  category: string;
  secretWord: string | null; // hidden for impostor until finished
  impostorSeats: number[] | null; // hidden until finished
  players: ImpostorPlayerDTO[];
  lastEventText: string;
  winnerSide: 'citizens' | 'impostor' | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 2. PINTURILLO (2-8P)
export interface PinturilloPointDTO {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface PinturilloStrokeDTO {
  id: string;
  color: string;
  size: number;
  points: PinturilloPointDTO[];
}

export interface PinturilloChatDTO {
  id: string;
  seat: number | null;
  text: string;
  system?: boolean;
  correct?: boolean;
}

export interface PinturilloPlayerDTO {
  seat: number;
  connected: boolean;
  score: number;
  guessedThisTurn: boolean;
}

export interface PinturilloPublicState {
  phase: 'waiting' | 'choosing' | 'drawing' | 'round_end' | 'finished';
  round: number;
  totalRounds: number;
  drawerSeat: number;
  wordChoices: string[] | null; // only populated for drawer during 'choosing'
  secretWord: string | null; // only populated for drawer or already guessed / round_end
  maskedWord: string; // e.g. "_ A _ _ O"
  timeLeft: number;
  strokes: PinturilloStrokeDTO[];
  chat: PinturilloChatDTO[];
  players: PinturilloPlayerDTO[];
  winnerSeat: number | null;
  statusText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 3. EL PUEBLO DUERME (4-12P)
export type PuebloRole =
  | 'wolf'
  | 'seer'
  | 'doctor'
  | 'witch'
  | 'hunter'
  | 'mayor'
  | 'jester'
  | 'cupid'
  | 'villager';

export interface PuebloConfig {
  wolfCount: number;
  seerCount: number;
  doctorCount: number;
  witchCount: number;
  hunterCount: number;
  mayorCount: number;
  jesterCount: number;
  cupidCount: number;
  cupidCanSelfLink: boolean;
  seerMode: 'exact_role' | 'team_only';
  doctorCanSelfHeal: boolean;
  doctorRepeatTarget: boolean;
  witchHasHeal: boolean;
  witchHasPoison: boolean;
  hunterRevenge: boolean;
  mayorDoubleVote: boolean;
  revealRoleOnDeath: boolean;
  nightSeconds: number;
  daySeconds: number;
}

export interface PuebloSeerFinding {
  seat: number;
  resultLabel: string;
  isWolf: boolean;
}

export interface PuebloPlayerDTO {
  seat: number;
  name: string;
  connected: boolean;
  alive: boolean;
  revealedRole: PuebloRole | null; // visible according to revealRoleOnDeath / finished / fellow wolves
  votedFor: number | 'skip' | null;
}

export interface PuebloChatDTO {
  id: string;
  seat: number | null;
  text: string;
  system?: boolean;
}

export interface PuebloPublicState {
  phase: 'waiting' | 'night' | 'day' | 'hunter_revenge' | 'finished';
  dayNumber: number;
  mySeat: number;
  hostSeat: number;
  myRole: PuebloRole;
  myLoverSeat: number | null;
  myLoverName: string | null;
  loversSeats: [number, number] | null;
  config: PuebloConfig;
  seerFindings: PuebloSeerFinding[];
  myNightSubmitted: boolean;
  lastDoctorTarget: number | null;
  witchHealRemaining: boolean;
  witchPoisonRemaining: boolean;
  pendingHunterSeat: number | null;
  hunterReason: string | null;
  timeLeft: number;
  players: PuebloPlayerDTO[];
  chat: PuebloChatDTO[];
  lastDawnText: string;
  winnerSide: 'town' | 'wolves' | 'jester' | 'lovers' | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 4. YAHTZEE (2-4P)
export type YahtzeeDiceCount = 5 | 6;

export type YahtzeeCategoryId =
  | 'ones'
  | 'twos'
  | 'threes'
  | 'fours'
  | 'fives'
  | 'sixes'
  | 'three_kind'
  | 'four_kind'
  | 'three_pairs'
  | 'full_house'
  | 'double_trio'
  | 'small_straight'
  | 'large_straight'
  | 'super_straight'
  | 'five_kind'
  | 'yahtzee'
  | 'chance';

export interface YahtzeePlayerDTO {
  seat: number;
  connected: boolean;
  scores: Partial<Record<YahtzeeCategoryId, number>>;
  yahtzeeBonus: number;
  upperSum: number;
  upperBonus: number;
  totalScore: number;
}

export interface YahtzeePublicState {
  phase: 'waiting' | 'playing' | 'finished';
  diceCount: YahtzeeDiceCount;
  players: YahtzeePlayerDTO[];
  turnSeat: number;
  dice: number[];
  held: boolean[];
  rollsLeft: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 5. DOMINÓ (2-4P)
export interface DominoTileDTO {
  id: string;
  a: number; // left/top pips 0..6
  b: number; // right/bottom pips 0..6
}

export interface DominoChainTileDTO {
  id: string;
  left: number;
  right: number;
  bySeat: number;
}

export interface DominoPlayerDTO {
  seat: number;
  connected: boolean;
  tileCount: number;
  pipSum: number | null; // revealed when finished
}

export interface DominoPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  myHand: DominoTileDTO[];
  chain: DominoChainTileDTO[];
  leftEnd: number | null;
  rightEnd: number | null;
  boneyardCount: number;
  players: DominoPlayerDTO[];
  turnSeat: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 6. SHARED SPANISH CARD DTO (used by Presidente, Mentiroso, Ronda, Chinchón)
export type SpanishCardSuit = 'oros' | 'copas' | 'espadas' | 'bastos';

export interface SpanishCardDTO {
  id: string;
  suit: SpanishCardSuit;
  rank: number; // 1..7, 10, 11, 12
}

// 7. EL PRESIDENTE / EL CULO (2-6P)
export interface PresidentePlayerDTO {
  seat: number;
  connected: boolean;
  cardCount: number;
  passedThisTrick: boolean;
  finishOrder: number | null; // 0 = Presidente ... N-1 = Culo
}

export interface PresidentePublicState {
  phase: 'waiting' | 'playing' | 'finished';
  myHand: SpanishCardDTO[];
  players: PresidentePlayerDTO[];
  turnSeat: number;
  tableRank: number | null;
  tableCount: number;
  tableCards: SpanishCardDTO[];
  lastPlayerSeat: number | null;
  finishOrder: number[];
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 8. EL MENTIROSO (2-6P)
export interface MentirosoPlayerDTO {
  seat: number;
  connected: boolean;
  cardCount: number;
}

export interface MentirosoPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  myHand: SpanishCardDTO[];
  players: MentirosoPlayerDTO[];
  turnSeat: number;
  pileCount: number;
  currentDeclaredRank: number | null;
  lastPlaySeat: number | null;
  lastPlayCount: number;
  revealedLastPlay: {
    accuserSeat: number;
    targetSeat: number;
    wasLiar: boolean;
    cards: SpanishCardDTO[];
  } | null;
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 9. EL UNO (2-6P)
export type UnoColor = 'red' | 'blue' | 'green' | 'yellow' | 'wild';
export type UnoValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface UnoCardDTO {
  id: string;
  color: UnoColor;
  value: UnoValue;
}

export interface UnoPlayerDTO {
  seat: number;
  connected: boolean;
  cardCount: number;
  saidUno: boolean;
}

export interface UnoPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  myHand: UnoCardDTO[];
  players: UnoPlayerDTO[];
  topCard: UnoCardDTO | null;
  activeColor: Exclude<UnoColor, 'wild'>;
  direction: 1 | -1;
  deckCount: number;
  turnSeat: number;
  drawnPlayableCardId: string | null;
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 10. LA RONDA ESPAÑOLA (2-4P)
export interface RondaPlayerDTO {
  seat: number;
  connected: boolean;
  handCount: number;
  capturedCount: number;
  points: number;
  bonusPoints: number;
  lastCall: 'Ronda (+1)' | 'Tringa (+5)' | null;
}

export interface RondaPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  myHand: SpanishCardDTO[];
  tableCards: SpanishCardDTO[];
  lastThrownCard: SpanishCardDTO | null;
  lastThrownSeat: number | null;
  deckCount: number;
  players: RondaPlayerDTO[];
  turnSeat: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 11. EL CHINCHÓN (2-4P)
export interface ChinchonPlayerDTO {
  seat: number;
  connected: boolean;
  handCount: number;
  totalPoints: number;
  eliminated: boolean;
  roundDelta: number | null;
  revealedHand: SpanishCardDTO[] | null;
}

export interface ChinchonPublicState {
  phase: 'waiting' | 'playing' | 'round_end' | 'finished';
  subPhase: 'draw' | 'discard';
  roundNumber: number;
  myHand: SpanishCardDTO[];
  discardTop: SpanishCardDTO | null;
  deckCount: number;
  players: ChinchonPlayerDTO[];
  turnSeat: number;
  closerSeat: number | null;
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 12. PÓKER TEXAS HOLD'EM (2-6P)
export interface PokerCardDTO {
  id: string;
  suit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  rank: number; // 2..14 (14=Ace)
}

export interface PokerPlayerDTO {
  seat: number;
  connected: boolean;
  chips: number;
  betThisStreet: number;
  totalBetHand: number;
  folded: boolean;
  allIn: boolean;
  busted: boolean;
  lastAction: string | null;
  revealedCards: PokerCardDTO[] | null;
  bestHandName: string | null;
}

export interface PokerPublicState {
  phase: 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'finished';
  matchId: number;
  buyIn: number;
  handNumber: number;
  myCards: PokerCardDTO[];
  community: PokerCardDTO[];
  pot: number;
  currentBet: number;
  minRaise: number;
  dealerSeat: number;
  turnSeat: number | null;
  players: PokerPlayerDTO[];
  winnerSeats: number[];
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 13. MONOPOLY (2-4P)
export type MonopolyColorGroup =
  | 'brown'
  | 'lightblue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkblue'
  | 'station'
  | 'utility';

export interface MonopolySquareOwnershipDTO {
  ownerSeat: number | null;
  houses: number; // 0..4 houses, 5 = hotel
  mortgaged: boolean;
}

export interface MonopolyPlayerDTO {
  seat: number;
  connected: boolean;
  money: number;
  pos: number; // 0..39
  inJail: boolean;
  jailTurns: number;
  bankrupt: boolean;
}

export interface MonopolyPublicState {
  phase: 'waiting' | 'rolling' | 'awaiting_buy' | 'turn_end' | 'finished';
  turnSeat: number;
  lastDice: [number, number] | null;
  doublesCount: number;
  players: MonopolyPlayerDTO[];
  boardState: Record<number, MonopolySquareOwnershipDTO>;
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 14. CATAN (2-4P)
export type CatanResource = 'wood' | 'brick' | 'sheep' | 'wheat' | 'ore';
export type CatanTerrain = CatanResource | 'desert';
export type CatanDevCard = 'knight' | 'vp' | 'road_building' | 'year_plenty' | 'monopoly';

export interface CatanHexDTO {
  id: number;
  q: number;
  r: number;
  terrain: CatanTerrain;
  numberToken: number | null;
}

export interface CatanVertexStateDTO {
  ownerSeat: number;
  level: 1 | 2; // 1 = settlement, 2 = city
}

export interface CatanTradeOfferDTO {
  fromSeat: number;
  give: Partial<Record<CatanResource, number>>;
  want: Partial<Record<CatanResource, number>>;
}

export interface CatanPlayerDTO {
  seat: number;
  connected: boolean;
  color: 'red' | 'blue' | 'amber' | 'emerald';
  resourceCount: number;
  devCardCount: number;
  knightsPlayed: number;
  longestRoadLen: number;
  publicVP: number;
  hasLongestRoad: boolean;
  hasLargestArmy: boolean;
}

export interface CatanPublicState {
  phase:
    | 'waiting'
    | 'setup_settlement'
    | 'setup_road'
    | 'rolling'
    | 'discard_robber'
    | 'move_robber'
    | 'playing'
    | 'finished';
  turnSeat: number;
  lastDice: [number, number] | null;
  robberHexId: number;
  hexes: CatanHexDTO[];
  vertices: Record<number, CatanVertexStateDTO>;
  edges: Record<number, number>; // edgeId -> ownerSeat
  myResources: Record<CatanResource, number>;
  myDevCards: CatanDevCard[];
  playedDevThisTurn: boolean;
  freeRoadsRemaining: number;
  discardNeededSeats: number[];
  tradeOffer: CatanTradeOfferDTO | null;
  players: CatanPlayerDTO[];
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 15. PAREJAS DE CARTAS / MEMORY (2P)
export interface MemoryCardPublicDTO {
  index: number;
  pairId: number | null;
  revealed: boolean;
  matchedBy: number | null;
}

export interface MemoryPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  cols: number;
  rows: number;
  cards: MemoryCardPublicDTO[];
  scores: [number, number];
  turnSeat: number;
  firstIndex: number | null;
  secondIndex: number | null;
  resolving: boolean;
  movesCount: number;
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 16. DAMAS / CHECKERS (2P)
export interface CheckersPieceDTO {
  color: 'w' | 'b';
  king: boolean;
}

export interface CheckersPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  board: (CheckersPieceDTO | null)[][];
  turnSeat: 0 | 1;
  chainFrom: [number, number] | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  counts: [number, number];
  winnerSeat: number | 'draw' | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 17. AJEDREZ / CHESS (2P)
export type ChessColor = 'w' | 'b';
export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface ChessPieceDTO {
  color: ChessColor;
  type: ChessPieceType;
}

export interface ChessCastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  board: (ChessPieceDTO | null)[][];
  turnSeat: 0 | 1;
  castling: ChessCastlingRights;
  enPassant: [number, number] | null;
  halfMoveClock: number;
  moveCount: number;
  lastMove: { from: [number, number]; to: [number, number]; notation: string } | null;
  inCheck: boolean;
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
  winnerSeat: number | 'draw' | null;
  endReason: string | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

export type ExtraRoomSnapshot =
  | { gameId: 'impostor'; state: ImpostorPublicState }
  | { gameId: 'pinturillo'; state: PinturilloPublicState }
  | { gameId: 'pueblo'; state: PuebloPublicState }
  | { gameId: 'yahtzee'; state: YahtzeePublicState }
  | { gameId: 'domino'; state: DominoPublicState }
  | { gameId: 'presidente'; state: PresidentePublicState }
  | { gameId: 'mentiroso'; state: MentirosoPublicState }
  | { gameId: 'uno'; state: UnoPublicState }
  | { gameId: 'ronda'; state: RondaPublicState }
  | { gameId: 'chinchon'; state: ChinchonPublicState }
  | { gameId: 'poker'; state: PokerPublicState }
  | { gameId: 'monopoly'; state: MonopolyPublicState }
  | { gameId: 'catan'; state: CatanPublicState }
  | { gameId: 'memory'; state: MemoryPublicState }
  | { gameId: 'checkers'; state: CheckersPublicState }
  | { gameId: 'chess'; state: ChessPublicState }
  | { gameId: 'roulette'; state: RouletteOnlinePublicState }
  | { gameId: 'bingo'; state: BingoPublicState }
  | { gameId: 'cluedo'; state: CluedoPublicState }
  | { gameId: 'billiards'; state: BilliardsPublicState }
  | { gameId: 'rummy'; state: RummyPublicState }
  | { gameId: 'humanidad'; state: HumanidadPublicState };

// 18. RULETA ONLINE (2-4P)
export interface RouletteOnlinePlayerDTO {
  seat: number;
  connected: boolean;
  chips: number;
  bets: Record<string, number>;
  totalBet: number;
  ready: boolean;
  canUndo: boolean;
  canRepeat: boolean;
  lastReturned: number;
  lastNet: number;
}

export interface RouletteOnlinePublicState {
  phase: 'waiting' | 'betting' | 'spinning' | 'finished';
  roundNumber: number;
  spinId: number;
  mySeat: number;
  hostSeat: number;
  winningNumber: number | null;
  history: number[];
  players: RouletteOnlinePlayerDTO[];
  lastEventText: string;
  winnerSeat: number | 'draw' | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 19. BINGO 90 BOLAS (2-10P)
export interface BingoCardDTO {
  // 3 rows x 9 columns; null = blank space
  grid: (number | null)[][];
  marked: boolean[][];
}

export interface BingoPlayerDTO {
  seat: number;
  connected: boolean;
  markedCount: number;
  hasLine: boolean;
  hasBingo: boolean;
}

export interface BingoPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  matchId: number;
  stake: number;
  pot: number;
  linePrize: number;
  bingoPrize: number;
  mySeat: number;
  hostSeat: number;
  myCard: BingoCardDTO;
  drawnNumbers: number[];
  lastBall: number | null;
  remainingCount: number;
  autoDraw: boolean;
  lineWinnerSeat: number | null;
  lineWinningRow: number | null;
  bingoWinnerSeat: number | null;
  winnerSeat: number | null;
  players: BingoPlayerDTO[];
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

export type ExtraClientMessage =
  | { type: 'impostor:clue'; clue: string }
  | { type: 'impostor:call_vote' }
  | { type: 'impostor:vote'; targetSeat: number | 'skip' }
  | { type: 'impostor:guess_word'; word: string }
  | { type: 'pinturillo:pick_word'; word: string }
  | { type: 'pinturillo:stroke'; stroke: PinturilloStrokeDTO }
  | { type: 'pinturillo:undo' }
  | { type: 'pinturillo:clear' }
  | { type: 'pinturillo:guess'; text: string }
  | { type: 'pueblo:set_config'; config: Partial<PuebloConfig> }
  | {
      type: 'pueblo:night_action';
      targetSeat?: number;
      witchHeal?: boolean;
      witchPoisonSeat?: number | null;
      cupidTargets?: [number, number];
    }
  | { type: 'pueblo:hunter_shoot'; targetSeat: number | 'skip' }
  | { type: 'pueblo:chat'; text: string }
  | { type: 'pueblo:vote'; targetSeat: number | 'skip' }
  | { type: 'yahtzee:set_dice_count'; diceCount: YahtzeeDiceCount }
  | { type: 'yahtzee:roll' }
  | { type: 'yahtzee:toggle_hold'; dieIndex: number }
  | { type: 'yahtzee:score'; category: YahtzeeCategoryId }
  | { type: 'domino:play'; tileId: string; end: 'left' | 'right' }
  | { type: 'domino:draw' }
  | { type: 'domino:pass' }
  | { type: 'presidente:play'; cardIds: string[] }
  | { type: 'presidente:pass' }
  | { type: 'mentiroso:play'; cardIds: string[]; claimedRank?: number }
  | { type: 'mentiroso:call' }
  | { type: 'uno:play'; cardId: string; chosenColor?: Exclude<UnoColor, 'wild'> }
  | { type: 'uno:draw' }
  | { type: 'uno:pass_drawn' }
  | { type: 'uno:call_uno' }
  | { type: 'uno:catch_uno'; targetSeat: number }
  | { type: 'ronda:play'; cardId: string }
  | { type: 'chinchon:draw'; source: 'deck' | 'discard' }
  | { type: 'chinchon:discard'; cardId: string; close?: boolean }
  | { type: 'chinchon:reorder'; fromIdx: number; toIdx: number }
  | { type: 'chinchon:next_round' }
  | { type: 'poker:set_buyin'; buyIn: number }
  | { type: 'poker:action'; action: 'fold' | 'check_call' | 'raise' | 'allin'; raiseTo?: number }
  | { type: 'poker:next_hand' }
  | { type: 'monopoly:roll' }
  | { type: 'monopoly:buy' }
  | { type: 'monopoly:decline_buy' }
  | { type: 'monopoly:build'; squareIdx: number }
  | { type: 'monopoly:sell_house'; squareIdx: number }
  | { type: 'monopoly:mortgage'; squareIdx: number }
  | { type: 'monopoly:pay_jail' }
  | { type: 'monopoly:end_turn' }
  | { type: 'catan:roll' }
  | { type: 'catan:build_settlement'; vertexId: number }
  | { type: 'catan:build_road'; edgeId: number }
  | { type: 'catan:upgrade_city'; vertexId: number }
  | { type: 'catan:buy_dev' }
  | {
      type: 'catan:play_dev';
      card: Exclude<CatanDevCard, 'vp'>;
      resource1?: CatanResource;
      resource2?: CatanResource;
      hexId?: number;
      stealSeat?: number;
    }
  | { type: 'catan:move_robber'; hexId: number; stealSeat?: number }
  | { type: 'catan:discard'; discard: Partial<Record<CatanResource, number>> }
  | { type: 'catan:bank_trade'; give: CatanResource; get: CatanResource }
  | {
      type: 'catan:propose_trade';
      give: Partial<Record<CatanResource, number>>;
      want: Partial<Record<CatanResource, number>>;
    }
  | { type: 'catan:respond_trade'; accept: boolean }
  | { type: 'catan:end_turn' }
  | { type: 'memory:flip'; index: number }
  | { type: 'checkers:move'; fromR: number; fromC: number; toR: number; toC: number }
  | {
      type: 'chess:move';
      fromR: number;
      fromC: number;
      toR: number;
      toC: number;
      promotion?: 'q' | 'r' | 'b' | 'n';
    }
  | { type: 'chess:resign' }
  | { type: 'roulette:sync_wallet'; chips: number }
  | { type: 'roulette:place_bets'; entries: Record<string, number> }
  | { type: 'roulette:undo' }
  | { type: 'roulette:clear' }
  | { type: 'roulette:double' }
  | { type: 'roulette:repeat' }
  | { type: 'roulette:reload' }
  | { type: 'roulette:toggle_ready' }
  | { type: 'roulette:spin' }
  | { type: 'bingo:reroll_card' }
  | { type: 'bingo:set_stake'; stake: number }
  | { type: 'bingo:toggle_mark'; row: number; col: number }
  | { type: 'bingo:draw_ball' }
  | { type: 'bingo:toggle_auto' }
  | { type: 'bingo:claim_line' }
  | { type: 'bingo:claim_bingo' }
  | { type: 'cluedo:roll' }
  | { type: 'cluedo:move'; r: number; c: number; usePassage?: boolean }
  | { type: 'cluedo:suggest'; suspect: CluedoSuspectId; weapon: CluedoWeaponId }
  | { type: 'cluedo:refute'; cardId: string }
  | { type: 'cluedo:accuse'; suspect: CluedoSuspectId; weapon: CluedoWeaponId; room: CluedoRoomId }
  | { type: 'cluedo:end_turn' }
  | {
      type: 'billiards:shoot';
      angle: number;
      power: number;
      cueX?: number;
      cueY?: number;
    }
  | { type: 'rummy:commit'; table: RummyMeldDTO[] }
  | { type: 'rummy:draw_pass' }
  | { type: 'humanidad:set_options'; targetScore?: 5 | 7; includeSpicy?: boolean }
  | { type: 'humanidad:submit'; cardIds: string[] }
  | { type: 'humanidad:pick_winner'; submissionId: string }
  | { type: 'humanidad:next_round' };

// 20. CLUEDO ONLINE (2-6P)
export type CluedoSuspectId = 'scarlett' | 'mustard' | 'white' | 'green' | 'peacock' | 'plum';
export type CluedoWeaponId = 'candlestick' | 'dagger' | 'pipe' | 'revolver' | 'rope' | 'wrench';
export type CluedoRoomId =
  | 'kitchen'
  | 'ballroom'
  | 'conservatory'
  | 'dining'
  | 'hall'
  | 'billiard'
  | 'library'
  | 'lounge'
  | 'study';

export type CluedoCardCategory = 'suspect' | 'weapon' | 'room';

export interface CluedoCardDTO {
  id: string;
  category: CluedoCardCategory;
  name: string;
}

export interface CluedoPlayerDTO {
  seat: number;
  name: string;
  suspectId: CluedoSuspectId;
  connected: boolean;
  eliminated: boolean;
  r: number;
  c: number;
  roomId: CluedoRoomId | null;
  pulledIntoRoom: boolean;
  cardCount: number;
}

export interface CluedoPendingSuggestion {
  bySeat: number;
  suspect: CluedoSuspectId;
  weapon: CluedoWeaponId;
  room: CluedoRoomId;
  refuterSeat: number | null;
}

export interface CluedoSecretClueDTO {
  id: string;
  fromSeat: number;
  fromName: string;
  card: CluedoCardDTO;
  round: number;
}

export interface CluedoPublicState {
  phase: 'waiting' | 'roll' | 'move' | 'action' | 'refuting' | 'finished';
  mySeat: number;
  hostSeat: number;
  turnSeat: number;
  round: number;
  dice: [number, number] | null;
  stepsLeft: number;
  suggestedThisTurn: boolean;
  myCards: CluedoCardDTO[];
  mySecretClues: CluedoSecretClueDTO[];
  suspectPositions: Record<CluedoSuspectId, { r: number; c: number; roomId: CluedoRoomId | null }>;
  players: CluedoPlayerDTO[];
  pendingSuggestion: CluedoPendingSuggestion | null;
  refuteCandidateIds: string[]; // populated ONLY for pending refuterSeat
  solution: {
    suspect: CluedoSuspectId;
    weapon: CluedoWeaponId;
    room: CluedoRoomId;
  } | null; // revealed ONLY when finished
  log: string[];
  lastEventText: string;
  winnerSeat: number | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 21. BILLAR 2D ONLINE (2P)
export type BilliardsGroup = 'solids' | 'stripes';

export interface BilliardsBallDTO {
  id: number; // 0 = cue ball, 1-7 = solids, 8 = black 8, 9-15 = stripes
  x: number;
  y: number;
  vx: number;
  vy: number;
  pocketed: boolean;
}

export interface BilliardsShotRecord {
  shotId: number;
  shooterSeat: number;
  angle: number;
  power: number;
  ballsBefore: BilliardsBallDTO[];
  pocketedIds: number[];
  firstHitBallId: number | null;
  foulReason: string | null;
}

export interface BilliardsPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  mySeat: number;
  turnSeat: 0 | 1;
  shotCount: number;
  balls: BilliardsBallDTO[];
  groups: [BilliardsGroup | null, BilliardsGroup | null];
  ballInHand: boolean;
  isBreakShot: boolean;
  lastShot: BilliardsShotRecord | null;
  winnerSeat: 0 | 1 | null;
  winReason: string | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 22. RUMMY DE FICHAS (2-4P)
export type RummyColor = 'red' | 'blue' | 'amber' | 'black';

export interface RummyTileDTO {
  id: string;
  color: RummyColor;
  num: number; // 1..13, 0 for joker
  isJoker: boolean;
}

export interface RummyMeldDTO {
  id: string;
  tiles: RummyTileDTO[];
}

export interface RummyPlayerDTO {
  seat: number;
  name: string;
  connected: boolean;
  tileCount: number;
  hasOpened: boolean;
  penaltyPoints: number | null;
}

export interface RummyPublicState {
  phase: 'waiting' | 'playing' | 'finished';
  mySeat: number;
  turnSeat: number;
  poolCount: number;
  table: RummyMeldDTO[];
  myRack: RummyTileDTO[];
  myHasOpened: boolean;
  players: RummyPlayerDTO[];
  lastEventText: string;
  winnerSeat: number | null;
  rematchVotes: number;
  myRematchVoted: boolean;
}

// 23. CARTAS CONTRA LA HUMANIDAD (3-8P)
export interface HumanidadBlackCardDTO {
  id: string;
  text: string;
  pick: 1 | 2;
  spice: 'normal' | 'picante';
}

export interface HumanidadWhiteCardDTO {
  id: string;
  text: string;
  spice: 'normal' | 'picante';
}

export interface HumanidadPlayerDTO {
  seat: number;
  name: string;
  connected: boolean;
  score: number;
  isCzar: boolean;
  hasSubmitted: boolean;
}

export interface HumanidadSubmissionDTO {
  id: string;
  ownerSeat: number | null; // null while judging
  cards: HumanidadWhiteCardDTO[];
  isWinner: boolean;
}

export interface HumanidadPublicState {
  phase: 'waiting' | 'submitting' | 'judging' | 'round_end' | 'finished';
  mySeat: number;
  hostSeat: number;
  round: number;
  targetScore: 5 | 7;
  includeSpicy: boolean;
  czarSeat: number;
  currentBlack: HumanidadBlackCardDTO;
  myHand: HumanidadWhiteCardDTO[];
  mySubmittedCards: HumanidadWhiteCardDTO[];
  players: HumanidadPlayerDTO[];
  submissions: HumanidadSubmissionDTO[];
  roundWinnerSeat: number | null;
  winnerSeat: number | null;
  lastEventText: string;
  rematchVotes: number;
  myRematchVoted: boolean;
}
