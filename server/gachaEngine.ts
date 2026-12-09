import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import type { GameId } from '../src/types/games.ts';
import {
  BOOSTER_CATALOG,
  CARD_BY_GAME_ID,
  CARD_CATALOG,
  computeFinalGameXoin,
  createEmptyBoosters,
  createEmptyCollection,
  EconomyProfileDTO,
  maxCardTier,
  PACK_CATALOG,
  PackId,
  PackRewardItem,
  RARITY_CONFIG,
  VALID_GAME_IDS,
  type ActiveBoosterState,
  type BoosterId,
  type CardCollectionEntry,
  type CardRarity,
} from './gachaCatalog.ts';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_PATH = path.join(DATA_DIR, 'economy-profiles.json');

// Session signing secret from env with secure random per-process fallback
const SESSION_SECRET: Buffer = (() => {
  const envSecret = process.env.ECONOMY_SESSION_SECRET;
  if (envSecret && envSecret.trim().length >= 16) {
    return crypto.createHash('sha256').update(envSecret.trim()).digest();
  }
  return crypto.randomBytes(32);
})();

interface StoredPlayerRecord {
  playerId: string;
  recoveryKey: string;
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
  createdAt: number;
  updatedAt: number;
}

export interface SignedEconomyBackup {
  profile: EconomyProfileDTO;
  economySignature: string;
  recoveryKey: string;
}

interface StoreFileShape {
  version: number;
  players: Record<string, StoredPlayerRecord>;
}

const VALID_PACK_IDS = new Set<PackId>(['basic', 'epic', 'legendary']);
const VALID_BOOSTER_IDS = new Set<BoosterId>(['boost_basic', 'boost_epic', 'boost_legendary']);
const VALID_FUSE_TIERS = new Set<CardRarity>(['normal', 'silver', 'gold']);
const VALID_HIGHEST_TIERS = new Set<CardCollectionEntry['highestTier']>([
  'none',
  'normal',
  'silver',
  'gold',
  'holo',
]);
const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function randomIntInclusive(min: number, max: number): number {
  if (max <= min) return min;
  return crypto.randomInt(min, max + 1);
}

interface WeightedOutcome<T> {
  weight: number; // integer basis points (sum = 1000)
  value: T;
}

function pickWeighted<T>(table: WeightedOutcome<T>[]): T {
  const total = table.reduce((acc, row) => acc + row.weight, 0);
  const roll = crypto.randomInt(0, total);
  let cursor = 0;
  for (const row of table) {
    cursor += row.weight;
    if (roll < cursor) {
      return row.value;
    }
  }
  return table[table.length - 1].value;
}

type SlotOutcomeSpec =
  | { kind: 'card'; rarity: CardRarity }
  | { kind: 'booster'; boosterId: BoosterId }
  | { kind: 'xoin_bag'; min: number; max: number; isJackpot: boolean; rarity: CardRarity };

const BASIC_GENERAL_TABLE: WeightedOutcome<SlotOutcomeSpec>[] = [
  { weight: 680, value: { kind: 'card', rarity: 'normal' } },
  { weight: 160, value: { kind: 'xoin_bag', min: 150, max: 300, isJackpot: false, rarity: 'normal' } },
  { weight: 110, value: { kind: 'booster', boosterId: 'boost_basic' } },
  { weight: 45, value: { kind: 'card', rarity: 'silver' } },
  { weight: 5, value: { kind: 'booster', boosterId: 'boost_epic' } },
];

const BASIC_GUARANTEED_TABLE: WeightedOutcome<SlotOutcomeSpec>[] = [
  { weight: 860, value: { kind: 'card', rarity: 'normal' } },
  { weight: 110, value: { kind: 'card', rarity: 'silver' } },
  { weight: 30, value: { kind: 'xoin_bag', min: 200, max: 350, isJackpot: false, rarity: 'normal' } },
];

const EPIC_GENERAL_TABLE: WeightedOutcome<SlotOutcomeSpec>[] = [
  { weight: 460, value: { kind: 'card', rarity: 'normal' } },
  { weight: 220, value: { kind: 'card', rarity: 'silver' } },
  { weight: 150, value: { kind: 'xoin_bag', min: 500, max: 900, isJackpot: false, rarity: 'silver' } },
  { weight: 100, value: { kind: 'booster', boosterId: 'boost_epic' } },
  { weight: 40, value: { kind: 'card', rarity: 'gold' } },
  { weight: 30, value: { kind: 'booster', boosterId: 'boost_basic' } },
];

const EPIC_GUARANTEED_TABLE: WeightedOutcome<SlotOutcomeSpec>[] = [
  { weight: 620, value: { kind: 'card', rarity: 'silver' } },
  { weight: 250, value: { kind: 'booster', boosterId: 'boost_epic' } },
  { weight: 110, value: { kind: 'card', rarity: 'gold' } },
  { weight: 20, value: { kind: 'xoin_bag', min: 1200, max: 1800, isJackpot: false, rarity: 'silver' } },
];

const LEGENDARY_GENERAL_TABLE: WeightedOutcome<SlotOutcomeSpec>[] = [
  { weight: 450, value: { kind: 'card', rarity: 'silver' } },
  { weight: 180, value: { kind: 'card', rarity: 'gold' } },
  { weight: 180, value: { kind: 'xoin_bag', min: 1500, max: 2500, isJackpot: false, rarity: 'gold' } },
  { weight: 140, value: { kind: 'booster', boosterId: 'boost_legendary' } },
  { weight: 50, value: { kind: 'booster', boosterId: 'boost_epic' } },
];

const LEGENDARY_SILVER_GOLD_TABLE: WeightedOutcome<SlotOutcomeSpec>[] = [
  { weight: 520, value: { kind: 'card', rarity: 'silver' } },
  { weight: 380, value: { kind: 'card', rarity: 'gold' } },
  { weight: 70, value: { kind: 'card', rarity: 'holo' } },
  { weight: 30, value: { kind: 'xoin_bag', min: 15000, max: 15000, isJackpot: true, rarity: 'holo' } },
];

const LEGENDARY_STAR_TABLE: WeightedOutcome<SlotOutcomeSpec>[] = [
  { weight: 400, value: { kind: 'card', rarity: 'gold' } },
  { weight: 280, value: { kind: 'booster', boosterId: 'boost_legendary' } },
  { weight: 180, value: { kind: 'xoin_bag', min: 1800, max: 2800, isJackpot: false, rarity: 'gold' } },
  { weight: 90, value: { kind: 'xoin_bag', min: 15000, max: 15000, isJackpot: true, rarity: 'holo' } },
  { weight: 50, value: { kind: 'card', rarity: 'holo' } },
];

export class GachaEconomyEngine {
  private players: Map<string, StoredPlayerRecord> = new Map();
  private writeChain: Promise<void> = Promise.resolve();
  private loaded = false;

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreFileShape>;
        if (parsed && parsed.players && typeof parsed.players === 'object') {
          for (const [id, rec] of Object.entries(parsed.players)) {
            if (rec && typeof rec.playerId === 'string') {
              this.players.set(id, this.normalizeRecord(rec));
            }
          }
        }
      }
    } catch {
      // Fresh store if missing/corrupt
    }
  }

  private normalizeRecord(rec: Partial<StoredPlayerRecord>): StoredPlayerRecord {
    const baseCollection = createEmptyCollection();
    if (rec.collection && typeof rec.collection === 'object') {
      for (const card of CARD_CATALOG) {
        const rawEntry = (rec.collection as Record<string, Partial<CardCollectionEntry>>)[card.gameId];
        if (rawEntry) {
          const normal = Math.max(0, Math.floor(rawEntry.normal || 0));
          const silver = Math.max(0, Math.floor(rawEntry.silver || 0));
          const gold = Math.max(0, Math.floor(rawEntry.gold || 0));
          const holo = Math.max(0, Math.floor(rawEntry.holo || 0));
          let highest = rawEntry.highestTier ?? 'none';
          if (holo > 0) highest = maxCardTier(highest, 'holo');
          else if (gold > 0) highest = maxCardTier(highest, 'gold');
          else if (silver > 0) highest = maxCardTier(highest, 'silver');
          else if (normal > 0) highest = maxCardTier(highest, 'normal');
          baseCollection[card.gameId] = { normal, silver, gold, holo, highestTier: highest };
        }
      }
    }

    const baseBoosters = createEmptyBoosters();
    if (rec.boosters && typeof rec.boosters === 'object') {
      for (const bid of VALID_BOOSTER_IDS) {
        baseBoosters[bid] = Math.max(0, Math.floor(rec.boosters[bid] || 0));
      }
    }

    let activeBooster: ActiveBoosterState | null = null;
    if (rec.activeBooster && typeof rec.activeBooster.expiresAt === 'number') {
      if (rec.activeBooster.expiresAt > Date.now() && VALID_BOOSTER_IDS.has(rec.activeBooster.boosterId)) {
        activeBooster = rec.activeBooster;
      }
    }

    return {
      playerId: rec.playerId || crypto.randomUUID(),
      recoveryKey:
        typeof rec.recoveryKey === 'string' && rec.recoveryKey.length >= 16
          ? rec.recoveryKey
          : crypto.randomBytes(24).toString('base64url'),
      xoins: Math.max(0, Math.floor(typeof rec.xoins === 'number' ? rec.xoins : 1000)),
      collection: baseCollection,
      boosters: baseBoosters,
      activeBooster,
      packsOpened: {
        basic: Math.max(0, Math.floor(rec.packsOpened?.basic || 0)),
        epic: Math.max(0, Math.floor(rec.packsOpened?.epic || 0)),
        legendary: Math.max(0, Math.floor(rec.packsOpened?.legendary || 0)),
      },
      totalPacksOpened: Math.max(0, Math.floor(rec.totalPacksOpened || 0)),
      totalJackpots: Math.max(0, Math.floor(rec.totalJackpots || 0)),
      lastDailyClaimDate: typeof rec.lastDailyClaimDate === 'string' ? rec.lastDailyClaimDate : null,
      dailyStreak: Math.max(0, Math.floor(rec.dailyStreak || 0)),
      claimedChallenges:
        rec.claimedChallenges && typeof rec.claimedChallenges === 'object' ? rec.claimedChallenges : {},
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
      updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
    };
  }

  private schedulePersist(): void {
    const snapshot: StoreFileShape = {
      version: 1,
      players: Object.fromEntries(this.players.entries()),
    };
    const payload = JSON.stringify(snapshot);
    this.writeChain = this.writeChain
      .then(async () => {
        await fsp.mkdir(DATA_DIR, { recursive: true });
        const tmp = `${STORE_PATH}.tmp`;
        await fsp.writeFile(tmp, payload, 'utf8');
        await fsp.rename(tmp, STORE_PATH);
      })
      .catch(() => {
        // Ignore transient write failures
      });
  }

  public signSessionToken(playerId: string): string {
    const issuedAt = Date.now();
    const payload = Buffer.from(JSON.stringify({ pid: playerId, iat: issuedAt }), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  public verifySessionToken(token: string | undefined | null): string | null {
    if (!token || typeof token !== 'string') return null;
    const dot = token.indexOf('.');
    if (dot <= 0) return null;
    const payload = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    if (!payload || !sig) return null;

    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { pid?: string };
      if (typeof decoded.pid === 'string' && decoded.pid.length >= 8) {
        return decoded.pid;
      }
    } catch {
      return null;
    }
    return null;
  }

  private getOrCreateRecord(playerId: string | null, initialSeedXoins?: number): StoredPlayerRecord {
    this.ensureLoaded();
    if (playerId && this.players.has(playerId)) {
      const rec = this.players.get(playerId)!;
      if (rec.activeBooster && rec.activeBooster.expiresAt <= Date.now()) {
        rec.activeBooster = null;
      }
      return rec;
    }
    const newId = playerId || crypto.randomUUID();
    // Only seed legacy local balance once for brand new profile, capped safely at 5000
    const safeSeed =
      typeof initialSeedXoins === 'number' && Number.isFinite(initialSeedXoins)
        ? Math.min(5000, Math.max(0, Math.floor(initialSeedXoins)))
        : 1000;
    const fresh = this.normalizeRecord({
      playerId: newId,
      xoins: safeSeed,
    });
    this.players.set(newId, fresh);
    this.schedulePersist();
    return fresh;
  }

  public toDTO(rec: StoredPlayerRecord): EconomyProfileDTO {
    const now = Date.now();
    const activeBooster =
      rec.activeBooster && rec.activeBooster.expiresAt > now ? rec.activeBooster : null;
    return {
      playerId: rec.playerId,
      xoins: rec.xoins,
      collection: rec.collection,
      boosters: rec.boosters,
      activeBooster,
      packsOpened: rec.packsOpened,
      totalPacksOpened: rec.totalPacksOpened,
      totalJackpots: rec.totalJackpots,
      lastDailyClaimDate: rec.lastDailyClaimDate,
      dailyStreak: rec.dailyStreak,
      claimedChallenges: rec.claimedChallenges,
      serverNow: now,
    };
  }

  public bootstrapSession(existingPlayerId: string | null, legacySeedXoins?: number): {
    playerId: string;
    token: string;
    profile: EconomyProfileDTO;
  } {
    const rec = this.getOrCreateRecord(existingPlayerId, legacySeedXoins);
    const token = this.signSessionToken(rec.playerId);
    return {
      playerId: rec.playerId,
      token,
      profile: this.toDTO(rec),
    };
  }

  public getProfileDTO(playerId: string): EconomyProfileDTO | null {
    this.ensureLoaded();
    const rec = this.players.get(playerId);
    if (!rec) return null;
    if (rec.activeBooster && rec.activeBooster.expiresAt <= Date.now()) {
      rec.activeBooster = null;
      this.schedulePersist();
    }
    return this.toDTO(rec);
  }

  public openPack(
    playerId: string,
    packId: PackId
  ): { ok: true; packId: PackId; items: PackRewardItem[]; profile: EconomyProfileDTO } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    if (!VALID_PACK_IDS.has(packId)) {
      return { ok: false, error: 'Tipo de sobre inválido.', status: 400 };
    }
    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }

    const pack = PACK_CATALOG[packId];
    if (rec.xoins < pack.price) {
      return {
        ok: false,
        error: `Necesitas ${pack.price.toLocaleString('es-ES')} Xoin para abrir este sobre.`,
        status: 400,
      };
    }

    // Deduct price upfront atomically before RNG rolls
    rec.xoins -= pack.price;

    const specs: SlotOutcomeSpec[] = [];
    if (packId === 'basic') {
      specs.push(pickWeighted(BASIC_GENERAL_TABLE));
      specs.push(pickWeighted(BASIC_GENERAL_TABLE));
      specs.push(pickWeighted(BASIC_GUARANTEED_TABLE));
    } else if (packId === 'epic') {
      specs.push(pickWeighted(EPIC_GENERAL_TABLE));
      specs.push(pickWeighted(EPIC_GENERAL_TABLE));
      specs.push(pickWeighted(EPIC_GENERAL_TABLE));
      specs.push(pickWeighted(EPIC_GUARANTEED_TABLE));
    } else {
      specs.push(pickWeighted(LEGENDARY_GENERAL_TABLE));
      specs.push(pickWeighted(LEGENDARY_GENERAL_TABLE));
      specs.push(pickWeighted(LEGENDARY_GENERAL_TABLE));
      specs.push(pickWeighted(LEGENDARY_SILVER_GOLD_TABLE));
      specs.push(pickWeighted(LEGENDARY_STAR_TABLE));
    }

    // Guarantee check for Epic: ensure at least 1 Silver+ card or Epic booster
    if (packId === 'epic') {
      const hasMinGuarantee = specs.some(
        (s) =>
          (s.kind === 'card' && (s.rarity === 'silver' || s.rarity === 'gold' || s.rarity === 'holo')) ||
          (s.kind === 'booster' && s.boosterId === 'boost_epic')
      );
      if (!hasMinGuarantee) {
        specs[specs.length - 1] = { kind: 'card', rarity: 'silver' };
      }
    }

    // Guarantee check for Legendary: ensure at least 1 Silver/Gold/Holo card directly
    if (packId === 'legendary') {
      const hasDirectHighCard = specs.some(
        (s) => s.kind === 'card' && (s.rarity === 'silver' || s.rarity === 'gold' || s.rarity === 'holo')
      );
      if (!hasDirectHighCard) {
        specs[3] = { kind: 'card', rarity: 'gold' };
      }
    }

    const rewards: PackRewardItem[] = [];
    for (const spec of specs) {
      if (spec.kind === 'card') {
        const cardDef = CARD_CATALOG[crypto.randomInt(0, CARD_CATALOG.length)];
        const entry = rec.collection[cardDef.gameId];
        const prevHighest = entry.highestTier;
        const isNewUnlock = prevHighest === 'none';

        entry[spec.rarity] += 1;
        entry.highestTier = maxCardTier(prevHighest, spec.rarity);
        const upgradedHighestTier = entry.highestTier !== prevHighest;

        rewards.push({
          kind: 'card',
          gameId: cardDef.gameId,
          gameName: cardDef.name,
          cardNumber: cardDef.number,
          category: cardDef.category,
          tagline: cardDef.tagline,
          rarity: spec.rarity,
          isNewUnlock,
          upgradedHighestTier,
          bonusPctAfter: RARITY_CONFIG[entry.highestTier === 'none' ? 'normal' : entry.highestTier].bonusPct,
        });
      } else if (spec.kind === 'booster') {
        const b = BOOSTER_CATALOG[spec.boosterId];
        // Saved directly into Backpack / Inventory, never auto-activated
        rec.boosters[b.id] = (rec.boosters[b.id] || 0) + 1;
        rewards.push({
          kind: 'booster',
          boosterId: b.id,
          name: b.name,
          multiplier: b.multiplier,
          durationSec: b.durationSec,
          rarity: b.rarity,
        });
      } else {
        const amount = randomIntInclusive(spec.min, spec.max);
        rec.xoins += amount;
        if (spec.isJackpot) {
          rec.totalJackpots += 1;
        }
        rewards.push({
          kind: 'xoin_bag',
          amount,
          isJackpot: spec.isJackpot,
          rarity: spec.rarity,
        });
      }
    }

    rec.packsOpened[packId] = (rec.packsOpened[packId] || 0) + 1;
    rec.totalPacksOpened += 1;
    rec.updatedAt = Date.now();
    this.schedulePersist();

    return {
      ok: true,
      packId,
      items: rewards,
      profile: this.toDTO(rec),
    };
  }

  public fuseCard(
    playerId: string,
    gameId: GameId,
    fromTier: CardRarity
  ): { ok: true; gameId: GameId; newTier: CardRarity; profile: EconomyProfileDTO } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    if (!VALID_GAME_IDS.has(gameId) || !VALID_FUSE_TIERS.has(fromTier)) {
      return { ok: false, error: 'Parámetros de fusión inválidos.', status: 400 };
    }
    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }

    const cfg = RARITY_CONFIG[fromTier];
    if (!cfg.nextTier || !cfg.fuseCost) {
      return { ok: false, error: 'Este nivel ya es el máximo.', status: 400 };
    }

    const entry = rec.collection[gameId];
    if (entry[fromTier] < cfg.fuseCost) {
      return {
        ok: false,
        error: `Necesitas ${cfg.fuseCost} cartas ${cfg.label} de ${CARD_BY_GAME_ID[gameId].name} para fusionar.`,
        status: 400,
      };
    }

    entry[fromTier] -= cfg.fuseCost;
    entry[cfg.nextTier] += 1;
    // Never lose the highest bonus tier reached
    entry.highestTier = maxCardTier(entry.highestTier, cfg.nextTier);
    rec.updatedAt = Date.now();
    this.schedulePersist();

    return {
      ok: true,
      gameId,
      newTier: cfg.nextTier,
      profile: this.toDTO(rec),
    };
  }

  public activateBooster(
    playerId: string,
    boosterId: BoosterId
  ): { ok: true; activeBooster: ActiveBoosterState; profile: EconomyProfileDTO } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    if (!VALID_BOOSTER_IDS.has(boosterId)) {
      return { ok: false, error: 'Potenciador inválido.', status: 400 };
    }
    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }

    const now = Date.now();
    if (rec.activeBooster && rec.activeBooster.expiresAt > now) {
      const remSec = Math.ceil((rec.activeBooster.expiresAt - now) / 1000);
      const mins = Math.floor(remSec / 60);
      const secs = String(remSec % 60).padStart(2, '0');
      return {
        ok: false,
        error: `Ya tienes ${rec.activeBooster.name} activo (${mins}:${secs} restantes).`,
        status: 409,
      };
    }

    const available = rec.boosters[boosterId] || 0;
    if (available < 1) {
      return { ok: false, error: 'No tienes unidades disponibles de este potenciador.', status: 400 };
    }

    const def = BOOSTER_CATALOG[boosterId];
    rec.boosters[boosterId] = available - 1;
    rec.activeBooster = {
      boosterId: def.id,
      name: def.name,
      multiplier: def.multiplier,
      durationSec: def.durationSec,
      startedAt: now,
      expiresAt: now + def.durationSec * 1000,
    };
    rec.updatedAt = now;
    this.schedulePersist();

    return {
      ok: true,
      activeBooster: rec.activeBooster,
      profile: this.toDTO(rec),
    };
  }

  public recordGameReward(
    playerId: string,
    gameId: GameId,
    baseAmount: number,
    applyMultiplier: boolean
  ): {
    ok: true;
    baseAmount: number;
    finalAmount: number;
    cardBonusPct: number;
    tempMultiplier: number;
    xoins: number;
    profile: EconomyProfileDTO;
  } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    if (!VALID_GAME_IDS.has(gameId)) {
      return { ok: false, error: 'Juego inválido.', status: 400 };
    }
    if (typeof baseAmount !== 'number' || !Number.isFinite(baseAmount) || baseAmount <= 0 || baseAmount > 50000) {
      return { ok: false, error: 'Cantidad inválida.', status: 400 };
    }

    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }

    const now = Date.now();
    if (rec.activeBooster && rec.activeBooster.expiresAt <= now) {
      rec.activeBooster = null;
    }

    const cleanBase = Math.floor(baseAmount);
    let finalAmount = cleanBase;
    let cardBonusPct = 0;
    let tempMultiplier = 1;

    if (applyMultiplier) {
      const entry = rec.collection[gameId];
      tempMultiplier = rec.activeBooster ? rec.activeBooster.multiplier : 1;
      const calc = computeFinalGameXoin(cleanBase, entry.highestTier, tempMultiplier);
      finalAmount = calc.finalAmount;
      cardBonusPct = calc.cardBonusPct;
      tempMultiplier = calc.tempMultiplier;
    }

    rec.xoins += finalAmount;
    rec.updatedAt = now;
    this.schedulePersist();

    return {
      ok: true,
      baseAmount: cleanBase,
      finalAmount,
      cardBonusPct,
      tempMultiplier,
      xoins: rec.xoins,
      profile: this.toDTO(rec),
    };
  }

  public spendXoins(
    playerId: string,
    amount: number
  ): { ok: true; xoins: number; profile: EconomyProfileDTO } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 100000) {
      return { ok: false, error: 'Importe inválido.', status: 400 };
    }
    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }
    const cost = Math.floor(amount);
    if (rec.xoins < cost) {
      return { ok: false, error: `Necesitas ${cost} Xoin.`, status: 400 };
    }
    rec.xoins -= cost;
    rec.updatedAt = Date.now();
    this.schedulePersist();

    return {
      ok: true,
      xoins: rec.xoins,
      profile: this.toDTO(rec),
    };
  }

  public claimRescue(
    playerId: string
  ): { ok: true; rewarded: number; xoins: number; profile: EconomyProfileDTO } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }
    if (rec.xoins >= 50) {
      return { ok: false, error: 'Tu saldo es suficiente para jugar sin rescate.', status: 400 };
    }
    rec.xoins += 50;
    rec.updatedAt = Date.now();
    this.schedulePersist();
    return {
      ok: true,
      rewarded: 50,
      xoins: rec.xoins,
      profile: this.toDTO(rec),
    };
  }

  public claimDailyBonus(
    playerId: string,
    clientDateKey: string,
    clientYesterdayKey: string
  ): { ok: true; claimed: boolean; reward: number; streak: number; isMilestone10: boolean; profile: EconomyProfileDTO } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clientDateKey) || !/^\d{4}-\d{2}-\d{2}$/.test(clientYesterdayKey)) {
      return { ok: false, error: 'Fecha inválida.', status: 400 };
    }
    // Sanity check date is within +/- 36 hours of server UTC time to prevent time-travel abuse
    const parsedClientMs = Date.parse(`${clientDateKey}T12:00:00Z`);
    if (Number.isNaN(parsedClientMs) || Math.abs(parsedClientMs - Date.now()) > 36 * 3600 * 1000) {
      return { ok: false, error: 'Fecha fuera de rango permitido.', status: 400 };
    }

    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }

    if (rec.lastDailyClaimDate === clientDateKey) {
      return {
        ok: true,
        claimed: false,
        reward: 0,
        streak: rec.dailyStreak,
        isMilestone10: false,
        profile: this.toDTO(rec),
      };
    }

    const nextStreak = rec.lastDailyClaimDate === clientYesterdayKey ? rec.dailyStreak + 1 : 1;
    const isMilestone10 = nextStreak > 0 && nextStreak % 10 === 0;
    const reward = isMilestone10 ? 1000 : 50;

    rec.lastDailyClaimDate = clientDateKey;
    rec.dailyStreak = nextStreak;
    rec.xoins += reward;
    rec.updatedAt = Date.now();
    this.schedulePersist();

    return {
      ok: true,
      claimed: true,
      reward,
      streak: nextStreak,
      isMilestone10,
      profile: this.toDTO(rec),
    };
  }

  public claimChallenge(
    playerId: string,
    claims: Array<{ challengeId: string; tierCount: number; reward: number }>
  ): { ok: true; credited: number; profile: EconomyProfileDTO } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }
    if (!Array.isArray(claims) || claims.length === 0 || claims.length > 200) {
      return { ok: false, error: 'Lista de retos inválida.', status: 400 };
    }

    let credited = 0;
    for (const c of claims) {
      if (
        typeof c.challengeId !== 'string' ||
        !c.challengeId ||
        typeof c.tierCount !== 'number' ||
        typeof c.reward !== 'number' ||
        c.reward <= 0 ||
        c.reward > 10000
      ) {
        continue;
      }
      const prevClaimed = rec.claimedChallenges[c.challengeId] || 0;
      if (c.tierCount > prevClaimed) {
        rec.claimedChallenges[c.challengeId] = c.tierCount;
        credited += Math.floor(c.reward);
      }
    }

    if (credited > 0) {
      rec.xoins += credited;
      rec.updatedAt = Date.now();
      this.schedulePersist();
    }

    return {
      ok: true,
      credited,
      profile: this.toDTO(rec),
    };
  }

  private clampInt(value: unknown, min: number, max: number, fallback = 0): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(value)));
  }

  private sanitizeImportedProfile(rawProfile: unknown): EconomyProfileDTO | null {
    if (!rawProfile || typeof rawProfile !== 'object' || Array.isArray(rawProfile)) {
      return null;
    }
    const p = rawProfile as Record<string, unknown>;
    if (
      typeof p.playerId !== 'string' ||
      p.playerId.length < 4 ||
      p.playerId.length > 80 ||
      FORBIDDEN_OBJECT_KEYS.has(p.playerId) ||
      !/^[a-zA-Z0-9_-]+$/.test(p.playerId)
    ) {
      return null;
    }

    const cleanCollection = createEmptyCollection();
    const rawCol =
      p.collection && typeof p.collection === 'object' && !Array.isArray(p.collection)
        ? (p.collection as Record<string, unknown>)
        : {};

    for (const card of CARD_CATALOG) {
      const entryRaw = rawCol[card.gameId];
      if (!entryRaw || typeof entryRaw !== 'object' || Array.isArray(entryRaw)) continue;
      const e = entryRaw as Record<string, unknown>;
      const normal = this.clampInt(e.normal, 0, 100000);
      const silver = this.clampInt(e.silver, 0, 100000);
      const gold = this.clampInt(e.gold, 0, 100000);
      const holo = this.clampInt(e.holo, 0, 100000);
      let highest: CardCollectionEntry['highestTier'] =
        typeof e.highestTier === 'string' && VALID_HIGHEST_TIERS.has(e.highestTier as CardCollectionEntry['highestTier'])
          ? (e.highestTier as CardCollectionEntry['highestTier'])
          : 'none';
      if (holo > 0) highest = maxCardTier(highest, 'holo');
      else if (gold > 0) highest = maxCardTier(highest, 'gold');
      else if (silver > 0) highest = maxCardTier(highest, 'silver');
      else if (normal > 0) highest = maxCardTier(highest, 'normal');
      cleanCollection[card.gameId] = { normal, silver, gold, holo, highestTier: highest };
    }

    const cleanBoosters = createEmptyBoosters();
    const rawBoosters =
      p.boosters && typeof p.boosters === 'object' && !Array.isArray(p.boosters)
        ? (p.boosters as Record<string, unknown>)
        : {};
    for (const bid of VALID_BOOSTER_IDS) {
      cleanBoosters[bid] = this.clampInt(rawBoosters[bid], 0, 10000);
    }

    let cleanActiveBooster: ActiveBoosterState | null = null;
    if (p.activeBooster && typeof p.activeBooster === 'object' && !Array.isArray(p.activeBooster)) {
      const ab = p.activeBooster as Record<string, unknown>;
      if (
        typeof ab.boosterId === 'string' &&
        VALID_BOOSTER_IDS.has(ab.boosterId as BoosterId) &&
        typeof ab.startedAt === 'number' &&
        Number.isFinite(ab.startedAt) &&
        typeof ab.expiresAt === 'number' &&
        Number.isFinite(ab.expiresAt)
      ) {
        const def = BOOSTER_CATALOG[ab.boosterId as BoosterId];
        cleanActiveBooster = {
          boosterId: def.id,
          name: def.name,
          multiplier: def.multiplier,
          durationSec: def.durationSec,
          startedAt: Math.floor(ab.startedAt),
          expiresAt: Math.floor(ab.expiresAt),
        };
      }
    }

    const rawPacks =
      p.packsOpened && typeof p.packsOpened === 'object' && !Array.isArray(p.packsOpened)
        ? (p.packsOpened as Record<string, unknown>)
        : {};

    const cleanClaims: Record<string, number> = {};
    if (
      p.claimedChallenges &&
      typeof p.claimedChallenges === 'object' &&
      !Array.isArray(p.claimedChallenges)
    ) {
      const rawClaims = p.claimedChallenges as Record<string, unknown>;
      const entries = Object.keys(rawClaims).slice(0, 250);
      for (const key of entries) {
        if (FORBIDDEN_OBJECT_KEYS.has(key) || !/^[a-zA-Z0-9_-]{1,64}$/.test(key)) continue;
        const val = this.clampInt(rawClaims[key], 0, 20, -1);
        if (val > 0) cleanClaims[key] = val;
      }
    }

    const lastDaily =
      typeof p.lastDailyClaimDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.lastDailyClaimDate)
        ? p.lastDailyClaimDate
        : null;

    return {
      playerId: p.playerId,
      xoins: this.clampInt(p.xoins, 0, 50000000, 1000),
      collection: cleanCollection,
      boosters: cleanBoosters,
      activeBooster: cleanActiveBooster,
      packsOpened: {
        basic: this.clampInt(rawPacks.basic, 0, 1000000),
        epic: this.clampInt(rawPacks.epic, 0, 1000000),
        legendary: this.clampInt(rawPacks.legendary, 0, 1000000),
      },
      totalPacksOpened: this.clampInt(p.totalPacksOpened, 0, 3000000),
      totalJackpots: this.clampInt(p.totalJackpots, 0, 100000),
      lastDailyClaimDate: lastDaily,
      dailyStreak: this.clampInt(p.dailyStreak, 0, 10000),
      claimedChallenges: cleanClaims,
      serverNow: Date.now(),
    };
  }

  private canonicalizeProfileForSign(dto: EconomyProfileDTO): string {
    const collectionCanonical: Record<string, CardCollectionEntry> = {};
    for (const card of CARD_CATALOG) {
      const e = dto.collection[card.gameId];
      collectionCanonical[card.gameId] = {
        normal: e.normal,
        silver: e.silver,
        gold: e.gold,
        holo: e.holo,
        highestTier: e.highestTier,
      };
    }
    const sortedClaims: Record<string, number> = {};
    for (const key of Object.keys(dto.claimedChallenges).sort()) {
      sortedClaims[key] = dto.claimedChallenges[key];
    }
    return JSON.stringify({
      playerId: dto.playerId,
      xoins: dto.xoins,
      collection: collectionCanonical,
      boosters: {
        boost_basic: dto.boosters.boost_basic,
        boost_epic: dto.boosters.boost_epic,
        boost_legendary: dto.boosters.boost_legendary,
      },
      activeBooster: dto.activeBooster
        ? {
            boosterId: dto.activeBooster.boosterId,
            name: dto.activeBooster.name,
            multiplier: dto.activeBooster.multiplier,
            durationSec: dto.activeBooster.durationSec,
            startedAt: dto.activeBooster.startedAt,
            expiresAt: dto.activeBooster.expiresAt,
          }
        : null,
      packsOpened: {
        basic: dto.packsOpened.basic,
        epic: dto.packsOpened.epic,
        legendary: dto.packsOpened.legendary,
      },
      totalPacksOpened: dto.totalPacksOpened,
      totalJackpots: dto.totalJackpots,
      lastDailyClaimDate: dto.lastDailyClaimDate,
      dailyStreak: dto.dailyStreak,
      claimedChallenges: sortedClaims,
    });
  }

  private signEconomyProfile(dto: EconomyProfileDTO): string {
    const canonical = this.canonicalizeProfileForSign(dto);
    return crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`backup:v1:${canonical}`)
      .digest('base64url');
  }

  private safeEqualStrings(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  public exportProfileBackup(
    playerId: string
  ): { ok: true; backup: SignedEconomyBackup } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    const rec = this.players.get(playerId);
    if (!rec) {
      return { ok: false, error: 'Sesión económica no encontrada.', status: 401 };
    }
    if (rec.activeBooster && rec.activeBooster.expiresAt <= Date.now()) {
      rec.activeBooster = null;
      this.schedulePersist();
    }
    const dto = this.toDTO(rec);
    const economySignature = this.signEconomyProfile(dto);
    return {
      ok: true,
      backup: {
        profile: dto,
        economySignature,
        recoveryKey: rec.recoveryKey,
      },
    };
  }

  public importProfileBackup(
    currentPlayerId: string | null,
    input: {
      profile?: unknown;
      economySignature?: unknown;
      recoveryKey?: unknown;
    }
  ): { ok: true; token: string; profile: EconomyProfileDTO } | { ok: false; error: string; status: number } {
    this.ensureLoaded();
    const sanitized = this.sanitizeImportedProfile(input?.profile);
    if (!sanitized) {
      return { ok: false, error: 'El formato del respaldo económico es inválido.', status: 400 };
    }

    // Handle offline-exported placeholder ('local'): safe cap to avoid arbitrary balance injection
    if (sanitized.playerId === 'local') {
      const rec = this.getOrCreateRecord(currentPlayerId, sanitized.xoins);
      const token = this.signSessionToken(rec.playerId);
      return { ok: true, token, profile: this.toDTO(rec) };
    }

    if (sanitized.playerId.length < 8) {
      return { ok: false, error: 'Identificador de cuenta económico inválido.', status: 400 };
    }

    const sig = typeof input?.economySignature === 'string' ? input.economySignature : '';
    const recKey = typeof input?.recoveryKey === 'string' ? input.recoveryKey : '';
    const expectedSig = this.signEconomyProfile(sanitized);
    const sigValid = sig.length > 0 && this.safeEqualStrings(sig, expectedSig);

    const existingRec = this.players.get(sanitized.playerId);
    const recoveryValid =
      Boolean(existingRec) &&
      recKey.length >= 16 &&
      this.safeEqualStrings(recKey, existingRec!.recoveryKey);

    if (!sigValid && !recoveryValid) {
      return {
        ok: false,
        error: 'La firma de seguridad del archivo no es válida o fue modificada.',
        status: 403,
      };
    }

    const now = Date.now();
    let targetRec: StoredPlayerRecord;

    if (sigValid) {
      const cleanActive =
        sanitized.activeBooster && sanitized.activeBooster.expiresAt > now
          ? sanitized.activeBooster
          : null;
      const chosenRecovery =
        existingRec?.recoveryKey ||
        (recKey.length >= 16 && recKey.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(recKey)
          ? recKey
          : crypto.randomBytes(24).toString('base64url'));

      targetRec = {
        playerId: sanitized.playerId,
        recoveryKey: chosenRecovery,
        xoins: sanitized.xoins,
        collection: sanitized.collection,
        boosters: sanitized.boosters,
        activeBooster: cleanActive,
        packsOpened: sanitized.packsOpened,
        totalPacksOpened: sanitized.totalPacksOpened,
        totalJackpots: sanitized.totalJackpots,
        lastDailyClaimDate: sanitized.lastDailyClaimDate,
        dailyStreak: sanitized.dailyStreak,
        claimedChallenges: sanitized.claimedChallenges,
        createdAt: existingRec?.createdAt ?? now,
        updatedAt: now,
      };
      this.players.set(targetRec.playerId, targetRec);
      this.schedulePersist();
    } else {
      // Recovery key matched existing server-authoritative profile after secret rotation
      targetRec = existingRec!;
      if (targetRec.activeBooster && targetRec.activeBooster.expiresAt <= now) {
        targetRec.activeBooster = null;
        this.schedulePersist();
      }
    }

    const token = this.signSessionToken(targetRec.playerId);
    return {
      ok: true,
      token,
      profile: this.toDTO(targetRec),
    };
  }
}

export const gachaEconomy = new GachaEconomyEngine();
