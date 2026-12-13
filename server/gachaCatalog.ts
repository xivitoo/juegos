import type { GameId } from '../src/types/games.ts';

export type CardRarity = 'normal' | 'silver' | 'gold' | 'holo';
export type CardHighestTier = 'none' | CardRarity;
export type PackId = 'basic' | 'epic' | 'legendary';
export type BoosterId = 'boost_basic' | 'boost_epic' | 'boost_legendary';

export interface CardRarityConfig {
  id: CardRarity;
  label: string;
  bonusPct: number;
  nextTier: CardRarity | null;
  fuseCost: number | null;
  order: number;
}

export const RARITY_CONFIG: Record<CardRarity, CardRarityConfig> = {
  normal: {
    id: 'normal',
    label: 'Normal',
    bonusPct: 2,
    nextTier: 'silver',
    fuseCost: 10,
    order: 1,
  },
  silver: {
    id: 'silver',
    label: 'Plata',
    bonusPct: 5,
    nextTier: 'gold',
    fuseCost: 25,
    order: 2,
  },
  gold: {
    id: 'gold',
    label: 'Oro',
    bonusPct: 12,
    nextTier: 'holo',
    fuseCost: 50,
    order: 3,
  },
  holo: {
    id: 'holo',
    label: 'Holográfica',
    bonusPct: 25,
    nextTier: null,
    fuseCost: null,
    order: 4,
  },
};

export const TIER_ORDER: Record<CardHighestTier, number> = {
  none: 0,
  normal: 1,
  silver: 2,
  gold: 3,
  holo: 4,
};

export function maxCardTier(a: CardHighestTier, b: CardHighestTier): CardHighestTier {
  return TIER_ORDER[a] >= TIER_ORDER[b] ? a : b;
}

export function getCardBonusPct(tier: CardHighestTier): number {
  if (tier === 'none') return 0;
  return RARITY_CONFIG[tier].bonusPct;
}

export interface BoosterDefinition {
  id: BoosterId;
  name: string;
  multiplier: number;
  durationSec: number;
  rarity: CardRarity;
  description: string;
}

export const BOOSTER_CATALOG: Record<BoosterId, BoosterDefinition> = {
  boost_basic: {
    id: 'boost_basic',
    name: 'Potenciador x1.5',
    multiplier: 1.5,
    durationSec: 5 * 60,
    rarity: 'normal',
    description: 'Multiplica x1.5 los Xoins ganados al finalizar partidas durante 5 minutos.',
  },
  boost_epic: {
    id: 'boost_epic',
    name: 'Potenciador x2',
    multiplier: 2,
    durationSec: 10 * 60,
    rarity: 'silver',
    description: 'Duplica (x2) los Xoins ganados al finalizar partidas durante 10 minutos.',
  },
  boost_legendary: {
    id: 'boost_legendary',
    name: 'Potenciador x3',
    multiplier: 3,
    durationSec: 15 * 60,
    rarity: 'gold',
    description: 'Triplica (x3) los Xoins ganados al finalizar partidas durante 15 minutos.',
  },
};

export interface CardDefinition {
  gameId: GameId;
  number: number;
  name: string;
  category: string;
  tagline: string;
}

export const CARD_CATALOG: CardDefinition[] = [
  { gameId: 'wordle', number: 1, name: 'Wordle', category: 'Palabras', tagline: 'Maestro de las 5 letras' },
  { gameId: 'wordChain', number: 2, name: 'Palabras Encadenadas', category: 'Palabras', tagline: 'Vínculo léxico sin fin' },
  { gameId: 'scrabble', number: 3, name: 'Scrabble', category: 'Palabras', tagline: 'Triple de palabra en el tablero' },
  { gameId: 'parchis', number: 4, name: 'Parchís', category: 'Tablero', tagline: 'Rey del seguro y el puente' },
  { gameId: 'oca', number: 5, name: 'La Oca', category: 'Tablero', tagline: 'De oca a oca y tiro otra vez' },
  { gameId: 'monopoly', number: 6, name: 'Monopoly', category: 'Estrategia', tagline: 'Magnate inmobiliario' },
  { gameId: 'catan', number: 7, name: 'Catan', category: 'Estrategia', tagline: 'Colono de los diez puntos' },
  { gameId: 'domino', number: 8, name: 'Dominó', category: 'Tablero', tagline: 'Doble seis de precisión' },
  { gameId: 'yahtzee', number: 9, name: 'Yahtzee', category: 'Azar', tagline: 'Repóker en el cubilete' },
  { gameId: 'jenga', number: 10, name: 'Jenga 3D', category: 'Habilidad', tagline: 'Pulso de acero en madera' },
  { gameId: 'impostor', number: 11, name: 'El Impostor', category: 'Social', tagline: 'Coartada perfecta' },
  { gameId: 'pinturillo', number: 12, name: 'Pinturillo', category: 'Social', tagline: 'Trazo veloz y acierto puro' },
  { gameId: 'pueblo', number: 13, name: 'El Pueblo Duerme', category: 'Social', tagline: 'Sombra bajo la luna llena' },
  { gameId: 'uno', number: 14, name: 'El UNO', category: 'Cartas', tagline: 'Cambio de sentido y +4' },
  { gameId: 'presidente', number: 15, name: 'El Presidente', category: 'Cartas', tagline: 'Trono de la baraja española' },
  { gameId: 'mentiroso', number: 16, name: 'El Mentiroso', category: 'Cartas', tagline: 'Farol impasible' },
  { gameId: 'ronda', number: 17, name: 'La Ronda Española', category: 'Cartas', tagline: 'Caída, tringa y mesa limpia' },
  { gameId: 'chinchon', number: 18, name: 'El Chinchón', category: 'Cartas', tagline: 'Escalera limpia de cierre' },
  { gameId: 'poker', number: 19, name: "Póker Hold'em", category: 'Cartas', tagline: 'All-in en el river' },
  { gameId: 'virus', number: 20, name: 'Virus!', category: 'Cartas', tagline: 'Inmunidad de cuatro órganos' },
  { gameId: 'battleship', number: 21, name: 'Hunde la Flota', category: 'Estrategia', tagline: 'Tocado y hundido al radar' },
  { gameId: 'connect4', number: 22, name: '4 en Raya', category: 'Tablero', tagline: 'Diagonal imbatible' },
  { gameId: 'tictactoe', number: 23, name: '3 en Raya', category: 'Tablero', tagline: 'Clásico de simetría pura' },
  { gameId: 'mastermind', number: 24, name: 'Mastermind', category: 'Lógica', tagline: 'Descifrador de códigos' },
  { gameId: 'blackjack', number: 25, name: 'Blackjack', category: 'Cartas', tagline: 'Veintiuno natural 3:2' },
  { gameId: 'slots', number: 26, name: 'Tragaperras', category: 'Azar', tagline: 'Triple alineación dorada' },
  { gameId: 'roulette', number: 27, name: 'Ruleta', category: 'Azar', tagline: 'Pleno directo al cero' },
  { gameId: 'bingo', number: 28, name: 'Bingo 90 Bolas', category: 'Azar', tagline: 'Cartón completo en sala' },
  { gameId: 'solitaire', number: 29, name: 'Solitario', category: 'Cartas', tagline: 'Cuatro fundaciones al Rey' },
  { gameId: 'brisca', number: 30, name: 'Brisca', category: 'Cartas', tagline: 'As de triunfo en la última baza' },
  { gameId: 'sudoku', number: 31, name: 'Sudoku', category: 'Lógica', tagline: 'Cuadrícula sin fisuras' },
  { gameId: 'minesweeper', number: 32, name: 'Buscaminas', category: 'Clásico', tagline: 'Campo despejado sin detonar' },
  { gameId: 'pong', number: 33, name: 'Ping Pong 2D', category: 'Arcade', tagline: 'Reflejos a sesenta cuadros' },
  { gameId: 'memory', number: 34, name: 'Parejas de Cartas', category: 'Cartas', tagline: 'Memoria fotográfica' },
  { gameId: 'checkers', number: 35, name: 'Damas', category: 'Tablero', tagline: 'Cadena múltiple y coronación' },
  { gameId: 'chess', number: 36, name: 'Ajedrez', category: 'Estrategia', tagline: 'Jaque mate en octava fila' },
  { gameId: 'cluedo', number: 37, name: 'Cluedo', category: 'Estrategia', tagline: 'Misterio resuelto en la mansión' },
  { gameId: 'billiards', number: 38, name: 'Billar 2D', category: 'Arcade', tagline: 'Bola 8 limpia en tronera' },
  { gameId: 'rummy', number: 39, name: 'Rummy de Fichas', category: 'Tablero', tagline: 'Apertura de treinta y mesa limpia' },
  { gameId: 'humanidad', number: 40, name: 'Cartas contra la Humanidad', category: 'Social', tagline: 'Combo brutal aprobado por el Zar' },
];

export const VALID_GAME_IDS = new Set<GameId>(CARD_CATALOG.map((c) => c.gameId));
export const CARD_BY_GAME_ID: Record<GameId, CardDefinition> = CARD_CATALOG.reduce(
  (acc, item) => {
    acc[item.gameId] = item;
    return acc;
  },
  {} as Record<GameId, CardDefinition>
);

export interface PackOddsEntry {
  label: string;
  chancePct: string;
  rarity: CardRarity | 'jackpot';
}

export interface PackDefinition {
  id: PackId;
  name: string;
  price: number;
  itemCount: number;
  subtitle: string;
  guarantee: string;
  odds: PackOddsEntry[];
}

export const PACK_CATALOG: Record<PackId, PackDefinition> = {
  basic: {
    id: 'basic',
    name: 'Sobre Básico',
    price: 500,
    itemCount: 3,
    subtitle: 'Cartas iniciales, potenciadores x1.5 y bolsas pequeñas.',
    guarantee: 'Incluye 1 carta garantizada (Normal o Plata).',
    odds: [
      { label: 'Carta Normal (40 juegos)', chancePct: '74,0 %', rarity: 'normal' },
      { label: 'Bolsa de Xoin pequeña (150–350)', chancePct: '11,7 %', rarity: 'normal' },
      { label: 'Potenciador x1.5 (5 min)', chancePct: '7,3 %', rarity: 'normal' },
      { label: 'Carta de Plata', chancePct: '6,7 %', rarity: 'silver' },
      { label: 'Potenciador x2 (10 min)', chancePct: '0,3 %', rarity: 'silver' },
    ],
  },
  epic: {
    id: 'epic',
    name: 'Sobre Épico',
    price: 1500,
    itemCount: 4,
    subtitle: 'Gran salto de rareza con Plata asegurada o x2.',
    guarantee: 'Asegura al menos 1 Carta de Plata (o superior) o Potenciador x2.',
    odds: [
      { label: 'Carta Normal (40 juegos)', chancePct: '34,5 %', rarity: 'normal' },
      { label: 'Carta de Plata', chancePct: '32,0 %', rarity: 'silver' },
      { label: 'Potenciador x2 (10 min)', chancePct: '13,8 %', rarity: 'silver' },
      { label: 'Bolsa de Xoin mediana (500–1.800)', chancePct: '11,7 %', rarity: 'silver' },
      { label: 'Carta de Oro', chancePct: '5,8 %', rarity: 'gold' },
      { label: 'Potenciador x1.5 (5 min)', chancePct: '2,2 %', rarity: 'normal' },
    ],
  },
  legendary: {
    id: 'legendary',
    name: 'Sobre Legendario',
    price: 5000,
    itemCount: 5,
    subtitle: 'Edición dorada con cartas de Oro, Holográficas y Jackpot.',
    guarantee: 'Asegura al menos 1 carta Plata/Oro directa, alto bonus y opción de Jackpot.',
    odds: [
      { label: 'Carta de Plata', chancePct: '37,4 %', rarity: 'silver' },
      { label: 'Carta de Oro', chancePct: '26,4 %', rarity: 'gold' },
      { label: 'Bolsa de Xoin grande (1.500–2.800)', chancePct: '14,4 %', rarity: 'gold' },
      { label: 'Potenciador x3 (15 min) o x2', chancePct: '17,0 %', rarity: 'gold' },
      { label: 'Carta Holográfica directa', chancePct: '2,4 %', rarity: 'holo' },
      { label: 'JACKPOT 15.000 Xoin', chancePct: '2,4 %', rarity: 'jackpot' },
    ],
  },
};

export interface CardCollectionEntry {
  normal: number;
  silver: number;
  gold: number;
  holo: number;
  highestTier: CardHighestTier;
}

export interface ActiveBoosterState {
  boosterId: BoosterId;
  name: string;
  multiplier: number;
  durationSec: number;
  startedAt: number;
  expiresAt: number;
}

export type PackRewardItem =
  | {
      kind: 'card';
      gameId: GameId;
      gameName: string;
      cardNumber: number;
      category: string;
      tagline: string;
      rarity: CardRarity;
      isNewUnlock: boolean;
      upgradedHighestTier: boolean;
      bonusPctAfter: number;
    }
  | {
      kind: 'booster';
      boosterId: BoosterId;
      name: string;
      multiplier: number;
      durationSec: number;
      rarity: CardRarity;
    }
  | {
      kind: 'xoin_bag';
      amount: number;
      isJackpot: boolean;
      rarity: CardRarity;
    };

export interface EconomyProfileDTO {
  playerId: string;
  xoins: number;
  collection: Record<GameId, CardCollectionEntry>;
  boosters: Record<BoosterId, number>;
  activeBooster: ActiveBoosterState | null;
  packsOpened: Record<PackId, number>;
  totalPacksOpened: number;
  totalJackpots: number;
  lastDailyClaimDate: string | null;
  dailyStreak: number;
  claimedChallenges: Record<string, number>;
  serverNow: number;
}

export function createEmptyCollection(): Record<GameId, CardCollectionEntry> {
  const out = {} as Record<GameId, CardCollectionEntry>;
  for (const card of CARD_CATALOG) {
    out[card.gameId] = {
      normal: 0,
      silver: 0,
      gold: 0,
      holo: 0,
      highestTier: 'none',
    };
  }
  return out;
}

export function createEmptyBoosters(): Record<BoosterId, number> {
  return {
    boost_basic: 0,
    boost_epic: 0,
    boost_legendary: 0,
  };
}

export function computeFinalGameXoin(
  baseXoin: number,
  highestTier: CardHighestTier,
  tempMultiplier: number
): { finalAmount: number; cardBonusPct: number; tempMultiplier: number } {
  const cleanBase = Math.max(0, Math.floor(baseXoin));
  const cardBonusPct = getCardBonusPct(highestTier);
  const cleanMult = tempMultiplier >= 1 ? tempMultiplier : 1;
  if (cleanBase <= 0) {
    return { finalAmount: 0, cardBonusPct, tempMultiplier: cleanMult };
  }
  const finalAmount = Math.max(
    1,
    Math.round(cleanBase * (1 + cardBonusPct / 100) * cleanMult)
  );
  return { finalAmount, cardBonusPct, tempMultiplier: cleanMult };
}
