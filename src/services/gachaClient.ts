import type {
  ActiveBoosterState,
  BoosterId,
  CardRarity,
  EconomyProfileDTO,
  PackId,
  PackRewardItem,
} from '../../server/gachaCatalog';
import type { GameId } from '../types/games';

// Token stays strictly in JS memory (never localStorage/sessionStorage)
let memoryToken: string | null = null;
let serverOffsetMs = 0;
let sessionPromise: Promise<EconomyProfileDTO | null> | null = null;

function syncServerClock(serverNow?: number): void {
  if (typeof serverNow === 'number' && Number.isFinite(serverNow)) {
    serverOffsetMs = serverNow - Date.now();
  }
}

export function getEconomyAdjustedNow(): number {
  return Date.now() + serverOffsetMs;
}

function buildHeaders(withBody = true): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XivIoT-Gacha',
  };
  if (withBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }
  return headers;
}

export async function bootstrapEconomySession(
  legacySeedXoins?: number
): Promise<EconomyProfileDTO | null> {
  if (sessionPromise) return sessionPromise;
  sessionPromise = (async () => {
    try {
      const resp = await fetch('./api/economy/session', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify(
          typeof legacySeedXoins === 'number' ? { legacySeedXoins } : {}
        ),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        ok?: boolean;
        token?: string;
        profile?: EconomyProfileDTO;
      };
      if (data.ok && data.token && data.profile) {
        memoryToken = data.token;
        syncServerClock(data.profile.serverNow);
        return data.profile;
      }
      return null;
    } catch {
      return null;
    } finally {
      sessionPromise = null;
    }
  })();
  return sessionPromise;
}

async function postAuthed<T>(
  url: string,
  body: Record<string, unknown>,
  allowRetry = true
): Promise<{ status: number; data: T | null }> {
  try {
    if (!memoryToken) {
      await bootstrapEconomySession();
    }
    const resp = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(true),
      body: JSON.stringify(body),
    });
    if (resp.status === 401 && allowRetry) {
      memoryToken = null;
      const booted = await bootstrapEconomySession();
      if (booted) {
        return postAuthed<T>(url, body, false);
      }
    }
    const data = (await resp.json().catch(() => null)) as T | null;
    return { status: resp.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

export async function openPackApi(
  packId: PackId
): Promise<
  | { ok: true; packId: PackId; items: PackRewardItem[]; profile: EconomyProfileDTO }
  | { ok: false; error: string }
> {
  const { status, data } = await postAuthed<{
    ok?: boolean;
    packId?: PackId;
    items?: PackRewardItem[];
    profile?: EconomyProfileDTO;
    error?: string;
  }>('./api/gacha/open', { packId });

  if (!data || status === 0) {
    return {
      ok: false,
      error: 'Sin conexión con el servidor para validar la apertura del sobre.',
    };
  }
  if (!data.ok || !data.profile || !data.items) {
    return { ok: false, error: data.error || 'No se pudo abrir el sobre.' };
  }
  syncServerClock(data.profile.serverNow);
  return {
    ok: true,
    packId: data.packId || packId,
    items: data.items,
    profile: data.profile,
  };
}

export async function fuseCardApi(
  gameId: GameId,
  fromTier: CardRarity
): Promise<
  | { ok: true; gameId: GameId; newTier: CardRarity; profile: EconomyProfileDTO }
  | { ok: false; error: string }
> {
  const { status, data } = await postAuthed<{
    ok?: boolean;
    gameId?: GameId;
    newTier?: CardRarity;
    profile?: EconomyProfileDTO;
    error?: string;
  }>('./api/gacha/fuse', { gameId, fromTier });

  if (!data || status === 0) {
    return { ok: false, error: 'Se requiere conexión para validar la fusión en el servidor.' };
  }
  if (!data.ok || !data.profile || !data.newTier) {
    return { ok: false, error: data.error || 'No se pudo fusionar la carta.' };
  }
  syncServerClock(data.profile.serverNow);
  return {
    ok: true,
    gameId,
    newTier: data.newTier,
    profile: data.profile,
  };
}

export async function activateBoosterApi(
  boosterId: BoosterId
): Promise<
  | { ok: true; activeBooster: ActiveBoosterState; profile: EconomyProfileDTO }
  | { ok: false; error: string }
> {
  const { status, data } = await postAuthed<{
    ok?: boolean;
    activeBooster?: ActiveBoosterState;
    profile?: EconomyProfileDTO;
    error?: string;
  }>('./api/gacha/activate-booster', { boosterId });

  if (!data || status === 0) {
    return { ok: false, error: 'Se requiere conexión para activar potenciadores.' };
  }
  if (!data.ok || !data.profile || !data.activeBooster) {
    return { ok: false, error: data.error || 'No se pudo activar el potenciador.' };
  }
  syncServerClock(data.profile.serverNow);
  return {
    ok: true,
    activeBooster: data.activeBooster,
    profile: data.profile,
  };
}

export async function syncGameRewardApi(
  gameId: GameId,
  baseAmount: number,
  applyMultiplier = true
): Promise<{ ok: boolean; finalAmount?: number; xoins?: number; profile?: EconomyProfileDTO }> {
  const { data } = await postAuthed<{
    ok?: boolean;
    finalAmount?: number;
    xoins?: number;
    profile?: EconomyProfileDTO;
  }>('./api/economy/game-reward', { gameId, baseAmount, applyMultiplier });
  if (data?.ok && data.profile) {
    syncServerClock(data.profile.serverNow);
    return {
      ok: true,
      finalAmount: data.finalAmount,
      xoins: data.xoins,
      profile: data.profile,
    };
  }
  return { ok: false };
}

export async function syncSpendApi(
  amount: number
): Promise<{ ok: boolean; xoins?: number; profile?: EconomyProfileDTO; error?: string }> {
  const { data } = await postAuthed<{
    ok?: boolean;
    xoins?: number;
    profile?: EconomyProfileDTO;
    error?: string;
  }>('./api/economy/spend', { amount });
  if (data?.ok && data.profile) {
    syncServerClock(data.profile.serverNow);
    return { ok: true, xoins: data.xoins, profile: data.profile };
  }
  return { ok: false, error: data?.error };
}

export async function syncRescueApi(): Promise<{
  ok: boolean;
  xoins?: number;
  profile?: EconomyProfileDTO;
}> {
  const { data } = await postAuthed<{
    ok?: boolean;
    xoins?: number;
    profile?: EconomyProfileDTO;
  }>('./api/economy/rescue', {});
  if (data?.ok && data.profile) {
    syncServerClock(data.profile.serverNow);
    return { ok: true, xoins: data.xoins, profile: data.profile };
  }
  return { ok: false };
}

export async function syncDailyApi(
  dateKey: string,
  yesterdayKey: string
): Promise<{
  ok: boolean;
  claimed?: boolean;
  reward?: number;
  streak?: number;
  isMilestone10?: boolean;
  profile?: EconomyProfileDTO;
}> {
  const { data } = await postAuthed<{
    ok?: boolean;
    claimed?: boolean;
    reward?: number;
    streak?: number;
    isMilestone10?: boolean;
    profile?: EconomyProfileDTO;
  }>('./api/economy/daily', { dateKey, yesterdayKey });
  if (data?.ok && data.profile) {
    syncServerClock(data.profile.serverNow);
    return {
      ok: true,
      claimed: data.claimed,
      reward: data.reward,
      streak: data.streak,
      isMilestone10: data.isMilestone10,
      profile: data.profile,
    };
  }
  return { ok: false };
}

export async function syncChallengeClaimApi(
  claims: Array<{ challengeId: string; tierCount: number; reward: number }>
): Promise<{ ok: boolean; profile?: EconomyProfileDTO }> {
  const { data } = await postAuthed<{
    ok?: boolean;
    profile?: EconomyProfileDTO;
  }>('./api/economy/challenge-claim', { claims });
  if (data?.ok && data.profile) {
    syncServerClock(data.profile.serverNow);
    return { ok: true, profile: data.profile };
  }
  return { ok: false };
}

export interface SignedEconomyBackup {
  profile: EconomyProfileDTO;
  economySignature: string;
  recoveryKey: string;
}

export async function exportEconomyBackupApi(): Promise<
  | { ok: true; backup: SignedEconomyBackup }
  | { ok: false; error: string }
> {
  try {
    if (!memoryToken) {
      await bootstrapEconomySession();
    }
    const resp = await fetch('./api/economy/export', {
      method: 'GET',
      credentials: 'include',
      headers: buildHeaders(false),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      backup?: SignedEconomyBackup;
      error?: string;
    } | null;
    if (!resp.ok || !data?.ok || !data.backup) {
      return {
        ok: false,
        error: data?.error || 'No se pudo obtener el respaldo económico del servidor.',
      };
    }
    syncServerClock(data.backup.profile.serverNow);
    return { ok: true, backup: data.backup };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor.' };
  }
}

export async function importEconomyBackupApi(backup: {
  profile: unknown;
  economySignature?: string;
  recoveryKey?: string;
}): Promise<
  | { ok: true; profile: EconomyProfileDTO }
  | { ok: false; error: string; offline?: boolean }
> {
  try {
    const resp = await fetch('./api/economy/import', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(true),
      body: JSON.stringify(backup),
    });
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      token?: string;
      profile?: EconomyProfileDTO;
      error?: string;
    } | null;
    if (!resp.ok || !data?.ok || !data.profile || !data.token) {
      return {
        ok: false,
        error: data?.error || 'No se pudo validar el respaldo en el servidor.',
      };
    }
    memoryToken = data.token;
    syncServerClock(data.profile.serverNow);
    return { ok: true, profile: data.profile };
  } catch {
    return {
      ok: false,
      offline: true,
      error: 'Se necesita conexión con el servidor para restaurar Xoins, cartas y mochila.',
    };
  }
}
