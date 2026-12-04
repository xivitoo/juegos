import React, { useEffect, useState } from 'react';
import type { PuebloConfig, PuebloPublicState, PuebloRole } from '../../../server/types';
import { OnlineRoomBar, OnlineRoomLobby } from '../../components/OnlineRoomUI';
import { useOnlineRoom } from '../../services/onlineClient';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';

export type PuebloMode = 'local' | 'online';

interface PuebloGameProps {
  mode: PuebloMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
  initialRoomCode?: string | null;
  onInitialRoomConsumed?: () => void;
}

const ROLE_LABELS: Record<PuebloRole, string> = {
  wolf: 'Lobo',
  seer: 'Vidente',
  doctor: 'Médico',
  witch: 'Bruja',
  hunter: 'Cazador',
  mayor: 'Alcalde',
  villager: 'Aldeano',
};

function getDefaultPuebloConfig(playerCount = 5): PuebloConfig {
  return {
    wolfCount: playerCount >= 6 ? 2 : 1,
    seerCount: 1,
    doctorCount: 1,
    witchCount: 0,
    hunterCount: 0,
    mayorCount: 0,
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

function normalizePuebloConfig(
  raw: Partial<PuebloConfig> | undefined,
  playerCount: number
): PuebloConfig {
  const cap = Math.max(4, Math.min(10, Math.round(playerCount || 5)));
  const maxWolves = Math.max(1, Math.min(3, Math.floor((cap - 1) / 2)));
  const wolfCount = Math.max(
    1,
    Math.min(maxWolves, Math.round(raw?.wolfCount ?? (cap >= 6 ? 2 : 1)))
  );
  let seerCount = raw?.seerCount === 0 ? 0 : 1;
  let doctorCount = raw?.doctorCount === 0 ? 0 : 1;
  let witchCount = raw?.witchCount ? 1 : 0;
  let hunterCount = raw?.hunterCount ? 1 : 0;
  let mayorCount = raw?.mayorCount ? 1 : 0;

  let used = wolfCount + seerCount + doctorCount + witchCount + hunterCount + mayorCount;
  if (used > cap && mayorCount > 0) {
    mayorCount = 0;
    used--;
  }
  if (used > cap && hunterCount > 0) {
    hunterCount = 0;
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

function summarizeConfig(cfg: PuebloConfig, count: number): string {
  const norm = normalizePuebloConfig(cfg, count);
  const specials =
    norm.wolfCount +
    norm.seerCount +
    norm.doctorCount +
    norm.witchCount +
    norm.hunterCount +
    norm.mayorCount;
  const villagers = Math.max(0, count - specials);
  const parts: string[] = [`${norm.wolfCount} ${norm.wolfCount === 1 ? 'Lobo' : 'Lobos'}`];
  if (norm.seerCount) parts.push('Vidente');
  if (norm.doctorCount) parts.push('Médico');
  if (norm.witchCount) parts.push('Bruja');
  if (norm.hunterCount) parts.push('Cazador');
  if (norm.mayorCount) parts.push('Alcalde');
  if (villagers > 0) parts.push(`${villagers} ${villagers === 1 ? 'Aldeano' : 'Aldeanos'}`);
  return parts.join(' · ');
}

function buildRoleDescription(role: PuebloRole, cfg: PuebloConfig): string {
  switch (role) {
    case 'wolf':
      return 'Elige una víctima en secreto cada noche sin ser descubierto durante el día.';
    case 'seer':
      return cfg.seerMode === 'team_only'
        ? 'Cada noche investiga a un jugador para saber si pertenece al Pueblo o es Lobo.'
        : 'Cada noche investiga a un jugador para descubrir su rol exacto.';
    case 'doctor': {
      const limits: string[] = [];
      if (!cfg.doctorCanSelfHeal) limits.push('sin autoprotección');
      if (!cfg.doctorRepeatTarget) limits.push('sin repetir objetivo');
      return `Cada noche protege a un jugador del ataque de los Lobos${
        limits.length ? ` (${limits.join(', ')})` : ''
      }.`;
    }
    case 'witch': {
      const pots: string[] = [];
      if (cfg.witchHasHeal) pots.push('poción de vida (1 uso)');
      if (cfg.witchHasPoison) pots.push('poción de veneno (1 uso)');
      return pots.length
        ? `Cuentas con ${pots.join(' y ')} para actuar de noche.`
        : 'Sin pociones activas en esta configuración.';
    }
    case 'hunter':
      return cfg.hunterRevenge
        ? 'Si mueres de noche o linchado, podrás disparar a otro jugador antes de caer.'
        : 'Rol de pueblo (disparo final desactivado en esta partida).';
    case 'mayor':
      return cfg.mayorDoubleVote
        ? 'Tu voto cuenta doble (×2) en las votaciones de día.'
        : 'Líder del pueblo (voto simple en esta configuración).';
    case 'villager':
      return 'Debate con atención durante el día y vota para expulsar a los Lobos.';
  }
}

interface PuebloConfigMenuProps {
  config: PuebloConfig;
  capacity: number;
  actualCount?: number;
  isOnline?: boolean;
  readOnly?: boolean;
  onChange: (patch: Partial<PuebloConfig>) => void;
  onPreset: (preset: 'classic' | 'chaos' | 'mystery') => void;
}

const PuebloConfigMenu: React.FC<PuebloConfigMenuProps> = ({
  config,
  capacity,
  actualCount,
  isOnline = false,
  readOnly = false,
  onChange,
  onPreset,
}) => {
  const effectiveNorm = normalizePuebloConfig(config, capacity);
  const maxWolves = Math.max(1, Math.min(3, Math.floor((capacity - 1) / 2)));
  const specialsUsed =
    effectiveNorm.wolfCount +
    effectiveNorm.seerCount +
    effectiveNorm.doctorCount +
    effectiveNorm.witchCount +
    effectiveNorm.hunterCount +
    effectiveNorm.mayorCount;
  const villagersCount = Math.max(0, capacity - specialsUsed);

  const toggleRole = (
    key: 'seerCount' | 'doctorCount' | 'witchCount' | 'hunterCount' | 'mayorCount'
  ) => {
    if (readOnly) return;
    soundService.tap();
    const currentlyOn = effectiveNorm[key] > 0;
    if (!currentlyOn && specialsUsed >= capacity) {
      soundService.error();
      return;
    }
    onChange({ [key]: currentlyOn ? 0 : 1 });
  };

  const ToggleRow: React.FC<{
    label: string;
    hint: string;
    checked: boolean;
    disabled?: boolean;
    onToggle: () => void;
  }> = ({ label, hint, checked, disabled, onToggle }) => (
    <button
      type="button"
      disabled={readOnly || disabled}
      onClick={() => {
        soundService.tap();
        onToggle();
      }}
      className={`w-full text-left px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
        disabled
          ? 'opacity-45 border-neutral-200 dark:border-neutral-800'
          : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900/70'
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 leading-tight">
          {label}
        </div>
        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
          {hint}
        </div>
      </div>
      <span
        aria-hidden="true"
        className={`shrink-0 inline-flex items-center w-10 h-6 rounded-full p-0.5 transition-colors ${
          checked
            ? 'bg-neutral-900 dark:bg-white justify-end'
            : 'bg-neutral-300 dark:bg-neutral-700 justify-start'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full ${
            checked ? 'bg-white dark:bg-neutral-950' : 'bg-white dark:bg-neutral-300'
          }`}
        />
      </span>
    </button>
  );

  return (
    <div className="space-y-3 text-left">
      {!readOnly && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Preajustes rápidos
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                onPreset('classic');
              }}
              className="min-h-[38px] px-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-[11px] font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Clásico
            </button>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                onPreset('chaos');
              }}
              className="min-h-[38px] px-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-[11px] font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Todos los roles
            </button>
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                onPreset('mystery');
              }}
              className="min-h-[38px] px-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-[11px] font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Misterio
            </button>
          </div>
        </div>
      )}

      {/* Role counts */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Selección de roles
          </span>
          <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
            Aldeanos automáticos: {villagersCount}
          </span>
        </div>

        {/* Wolf stepper */}
        <div className="px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-neutral-950 dark:text-white">
              Lobos ({effectiveNorm.wolfCount})
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Máx. {maxWolves} para mantener el equilibrio
            </div>
          </div>
          {!readOnly && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={effectiveNorm.wolfCount <= 1}
                onClick={() => {
                  soundService.tap();
                  onChange({ wolfCount: Math.max(1, effectiveNorm.wolfCount - 1) });
                }}
                aria-label="Reducir lobos"
                className="h-9 w-9 rounded-lg border border-neutral-300 dark:border-neutral-700 font-bold text-sm disabled:opacity-35"
              >
                −
              </button>
              <span className="font-mono-tabular text-xs font-extrabold w-5 text-center">
                {effectiveNorm.wolfCount}
              </span>
              <button
                type="button"
                disabled={effectiveNorm.wolfCount >= maxWolves}
                onClick={() => {
                  soundService.tap();
                  onChange({ wolfCount: Math.min(maxWolves, effectiveNorm.wolfCount + 1) });
                }}
                aria-label="Aumentar lobos"
                className="h-9 w-9 rounded-lg border border-neutral-300 dark:border-neutral-700 font-bold text-sm disabled:opacity-35"
              >
                +
              </button>
            </div>
          )}
        </div>

        {/* Special role toggles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {(
            [
              { key: 'seerCount', label: 'Vidente', active: effectiveNorm.seerCount > 0 },
              { key: 'doctorCount', label: 'Médico', active: effectiveNorm.doctorCount > 0 },
              { key: 'witchCount', label: 'Bruja', active: effectiveNorm.witchCount > 0 },
              { key: 'hunterCount', label: 'Cazador', active: effectiveNorm.hunterCount > 0 },
              { key: 'mayorCount', label: 'Alcalde', active: effectiveNorm.mayorCount > 0 },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={readOnly || (!item.active && specialsUsed >= capacity)}
              onClick={() => toggleRole(item.key)}
              className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-1.5 transition-colors ${
                item.active
                  ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] text-neutral-700 dark:text-neutral-300 disabled:opacity-40'
              }`}
            >
              <span className="truncate">{item.label}</span>
              <span className="text-[10px] font-extrabold opacity-80">
                {item.active ? 'SÍ' : 'NO'}
              </span>
            </button>
          ))}
        </div>

        {actualCount !== undefined && specialsUsed > actualCount && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-200">
            Hay {actualCount} en sala ahora: los roles extra entrarán cuando se unan más jugadores (hasta {specialsUsed}J) o se ajustarán al iniciar.
          </div>
        )}
      </div>

      {/* Role Powers */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Poderes y reglas
        </div>

        {/* Vidente power */}
        <div
          className={`px-3 py-2 rounded-xl border space-y-1.5 ${
            effectiveNorm.seerCount === 0
              ? 'opacity-45 border-neutral-200 dark:border-neutral-800'
              : 'border-neutral-200 dark:border-neutral-800'
          }`}
        >
          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
            Poder de la Vidente
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={readOnly || effectiveNorm.seerCount === 0}
              onClick={() => {
                soundService.tap();
                onChange({ seerMode: 'exact_role' });
              }}
              className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold border ${
                effectiveNorm.seerMode === 'exact_role'
                  ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Ver rol exacto
            </button>
            <button
              type="button"
              disabled={readOnly || effectiveNorm.seerCount === 0}
              onClick={() => {
                soundService.tap();
                onChange({ seerMode: 'team_only' });
              }}
              className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold border ${
                effectiveNorm.seerMode === 'team_only'
                  ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Solo Lobo / Pueblo
            </button>
          </div>
        </div>

        <ToggleRow
          label="Médico: autoprotección"
          hint="Permite que el Médico se proteja a sí mismo por la noche"
          checked={effectiveNorm.doctorCanSelfHeal}
          disabled={effectiveNorm.doctorCount === 0}
          onToggle={() => onChange({ doctorCanSelfHeal: !effectiveNorm.doctorCanSelfHeal })}
        />

        <ToggleRow
          label="Médico: repetir protegido"
          hint="Permite proteger al mismo jugador dos noches seguidas"
          checked={effectiveNorm.doctorRepeatTarget}
          disabled={effectiveNorm.doctorCount === 0}
          onToggle={() => onChange({ doctorRepeatTarget: !effectiveNorm.doctorRepeatTarget })}
        />

        <ToggleRow
          label="Bruja: poción de vida"
          hint="1 uso por partida para salvar a la víctima nocturna de los Lobos"
          checked={effectiveNorm.witchHasHeal}
          disabled={effectiveNorm.witchCount === 0}
          onToggle={() => onChange({ witchHasHeal: !effectiveNorm.witchHasHeal })}
        />

        <ToggleRow
          label="Bruja: poción de veneno"
          hint="1 uso por partida para eliminar a cualquier jugador durante la noche"
          checked={effectiveNorm.witchHasPoison}
          disabled={effectiveNorm.witchCount === 0}
          onToggle={() => onChange({ witchHasPoison: !effectiveNorm.witchHasPoison })}
        />

        <ToggleRow
          label="Cazador: disparo final"
          hint="Al morir puede elegir a un jugador vivo y eliminarlo consigo"
          checked={effectiveNorm.hunterRevenge}
          disabled={effectiveNorm.hunterCount === 0}
          onToggle={() => onChange({ hunterRevenge: !effectiveNorm.hunterRevenge })}
        />

        <ToggleRow
          label="Alcalde: voto doble (×2)"
          hint="Su voto pesa doble en el linchamiento de día"
          checked={effectiveNorm.mayorDoubleVote}
          disabled={effectiveNorm.mayorCount === 0}
          onToggle={() => onChange({ mayorDoubleVote: !effectiveNorm.mayorDoubleVote })}
        />

        <ToggleRow
          label="Revelar rol al morir"
          hint="Muestra el rol exacto de quien cae por la noche o linchado"
          checked={effectiveNorm.revealRoleOnDeath}
          onToggle={() => onChange({ revealRoleOnDeath: !effectiveNorm.revealRoleOnDeath })}
        />

        {isOnline && (
          <div className="px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-neutral-900 dark:text-neutral-100">
                Tiempo de Noche
              </span>
              <div className="flex gap-1">
                {[25, 40, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={readOnly}
                    onClick={() => {
                      soundService.tap();
                      onChange({ nightSeconds: sec });
                    }}
                    className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border ${
                      effectiveNorm.nightSeconds === sec
                        ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-neutral-900 dark:text-neutral-100">
                Tiempo de Día
              </span>
              <div className="flex gap-1">
                {[45, 60, 90].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={readOnly}
                    onClick={() => {
                      soundService.tap();
                      onChange({ daySeconds: sec });
                    }}
                    className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border ${
                      effectiveNorm.daySeconds === sec
                        ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                        : 'border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface LocalPuebloState {
  phase: 'setup' | 'night_pass' | 'day_vote' | 'hunter_revenge' | 'finished';
  dayNumber: number;
  count: number;
  config: PuebloConfig;
  roles: PuebloRole[];
  alive: boolean[];
  turnCursor: number;
  peekVisible: boolean;
  wolfTarget: number | null;
  doctorTarget: number | null;
  lastDoctorTarget: number | null;
  witchHealLeft: boolean;
  witchPoisonLeft: boolean;
  witchUseHeal: boolean;
  witchPoisonTarget: number | null;
  pendingHunterSeat: number | null;
  hunterResumeTo: 'day_vote' | 'night_pass' | null;
  seerResult: string | null;
  dawnMsg: string;
  winnerSide: 'town' | 'wolves' | null;
}

function createLocalSetupState(count: number, config: PuebloConfig): LocalPuebloState {
  const norm = normalizePuebloConfig(config, count);
  return {
    phase: 'setup',
    dayNumber: 1,
    count,
    config: norm,
    roles: Array(count).fill('villager'),
    alive: Array(count).fill(true),
    turnCursor: 0,
    peekVisible: false,
    wolfTarget: null,
    doctorTarget: null,
    lastDoctorTarget: null,
    witchHealLeft: norm.witchCount > 0 && norm.witchHasHeal,
    witchPoisonLeft: norm.witchCount > 0 && norm.witchHasPoison,
    witchUseHeal: false,
    witchPoisonTarget: null,
    pendingHunterSeat: null,
    hunterResumeTo: null,
    seerResult: null,
    dawnMsg: 'Configura los roles y poderes de la aldea',
    winnerSide: null,
  };
}

function startLocalPueblo(count: number, config: PuebloConfig): LocalPuebloState {
  const norm = normalizePuebloConfig(config, count);
  const pool: PuebloRole[] = [];
  for (let i = 0; i < norm.wolfCount; i++) pool.push('wolf');
  for (let i = 0; i < norm.seerCount; i++) pool.push('seer');
  for (let i = 0; i < norm.doctorCount; i++) pool.push('doctor');
  for (let i = 0; i < norm.witchCount; i++) pool.push('witch');
  for (let i = 0; i < norm.hunterCount; i++) pool.push('hunter');
  for (let i = 0; i < norm.mayorCount; i++) pool.push('mayor');
  while (pool.length < count) pool.push('villager');
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return {
    phase: 'night_pass',
    dayNumber: 1,
    count,
    config: norm,
    roles: pool,
    alive: Array(count).fill(true),
    turnCursor: 0,
    peekVisible: false,
    wolfTarget: null,
    doctorTarget: null,
    lastDoctorTarget: null,
    witchHealLeft: norm.witchCount > 0 && norm.witchHasHeal,
    witchPoisonLeft: norm.witchCount > 0 && norm.witchHasPoison,
    witchUseHeal: false,
    witchPoisonTarget: null,
    pendingHunterSeat: null,
    hunterResumeTo: null,
    seerResult: null,
    dawnMsg: 'Noche 1 · Pasa el dispositivo en secreto',
    winnerSide: null,
  };
}

function formatLocalVictim(idx: number, roles: PuebloRole[], cfg: PuebloConfig): string {
  return cfg.revealRoleOnDeath
    ? `J${idx + 1} (${ROLE_LABELS[roles[idx]]})`
    : `J${idx + 1} (rol oculto)`;
}

export const PuebloGame: React.FC<PuebloGameProps> = ({
  mode,
  restartNonce,
  onStatsChange,
  onMetaChange,
  initialRoomCode,
  onInitialRoomConsumed,
}) => {
  const online = useOnlineRoom({
    gameId: 'pueblo',
    initialRoomCode: mode === 'online' ? initialRoomCode : null,
    onInitialRoomConsumed,
  });

  const [localCount, setLocalCount] = useState(5);
  const [localConfig, setLocalConfig] = useState<PuebloConfig>(() => getDefaultPuebloConfig(5));
  const [local, setLocal] = useState<LocalPuebloState>(() =>
    createLocalSetupState(5, getDefaultPuebloConfig(5))
  );

  const [chatInput, setChatInput] = useState('');
  const [hideRole, setHideRole] = useState(false);
  const [onlineConfigOpen, setOnlineConfigOpen] = useState(false);

  // Witch draft controls for Online night phase
  const [onlineWitchHeal, setOnlineWitchHeal] = useState(false);
  const [onlineWitchPoisonSeat, setOnlineWitchPoisonSeat] = useState<number | null>(null);

  const onlineState: PuebloPublicState | null =
    mode === 'online' && online.room?.snapshot.gameId === 'pueblo'
      ? online.room.snapshot.state
      : null;

  useEffect(() => {
    setOnlineWitchHeal(false);
    setOnlineWitchPoisonSeat(null);
  }, [onlineState?.dayNumber, onlineState?.phase]);

  useEffect(() => {
    if (mode === 'local') {
      setLocal((prev) => createLocalSetupState(localCount, prev.config));
    }
  }, [mode, restartNonce, localCount]);

  useEffect(() => {
    if (mode === 'online') {
      if (!onlineState) onMetaChange('Sala online (4–10 jugadores)');
      else
        onMetaChange(
          `Día ${onlineState.dayNumber} · ${
            onlineState.phase === 'waiting'
              ? 'Configurando aldea'
              : onlineState.phase === 'night'
              ? `Noche (${onlineState.timeLeft}s)`
              : onlineState.phase === 'hunter_revenge'
              ? `Cazador (${onlineState.timeLeft}s)`
              : onlineState.phase === 'day'
              ? `Día (${onlineState.timeLeft}s)`
              : 'Fin'
          }`
        );
    } else {
      onMetaChange(
        local.phase === 'setup'
          ? `Presencial ${local.count}J · Configurar roles`
          : `Presencial ${local.count}J · Día ${local.dayNumber}`
      );
    }
  }, [local.count, local.dayNumber, local.phase, mode, onMetaChange, onlineState]);

  const recordStats = (won: boolean) => {
    const next = storageService.updateStats((prev) => ({
      ...prev,
      pueblo: {
        played: prev.pueblo.played + 1,
        won: prev.pueblo.won + (won ? 1 : 0),
      },
    }));
    onStatsChange(next);
  };

  const buildPresetPatch = (
    preset: 'classic' | 'chaos' | 'mystery',
    cap: number
  ): Partial<PuebloConfig> => {
    if (preset === 'classic') {
      return {
        ...getDefaultPuebloConfig(cap),
        wolfCount: cap >= 6 ? 2 : 1,
      };
    }
    if (preset === 'chaos') {
      return normalizePuebloConfig(
        {
          wolfCount: cap >= 7 ? 2 : 1,
          seerCount: 1,
          doctorCount: 1,
          witchCount: 1,
          hunterCount: 1,
          mayorCount: 1,
          seerMode: 'exact_role',
          doctorCanSelfHeal: true,
          doctorRepeatTarget: true,
          witchHasHeal: true,
          witchHasPoison: true,
          hunterRevenge: true,
          mayorDoubleVote: true,
          revealRoleOnDeath: true,
        },
        cap
      );
    }
    return normalizePuebloConfig(
      {
        wolfCount: cap >= 6 ? 2 : 1,
        seerCount: 1,
        doctorCount: 1,
        witchCount: cap >= 5 ? 1 : 0,
        hunterCount: cap >= 6 ? 1 : 0,
        mayorCount: 0,
        seerMode: 'team_only',
        doctorCanSelfHeal: false,
        doctorRepeatTarget: false,
        witchHasHeal: true,
        witchHasPoison: true,
        hunterRevenge: true,
        mayorDoubleVote: true,
        revealRoleOnDeath: false,
      },
      cap
    );
  };

  if (mode === 'online') {
    if (
      !online.room ||
      !onlineState ||
      onlineState.phase === 'waiting' ||
      online.room.playerCount < online.room.minPlayers
    ) {
      const isHost = online.room ? online.room.mySeat === onlineState?.hostSeat : false;
      const lobbyCfg = onlineState?.config || getDefaultPuebloConfig(10);
      const summary = summarizeConfig(
        lobbyCfg,
        Math.max(4, online.room?.playerCount ?? 4)
      );

      const lobbyExtra = online.room ? (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              setOnlineConfigOpen((v) => !v);
            }}
            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60"
          >
            <div className="min-w-0">
              <div className="text-xs font-bold text-neutral-950 dark:text-white">
                {isHost ? 'Configurar roles y poderes' : 'Roles y poderes de la sala'}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {summary}
              </div>
            </div>
            <span className="text-[11px] font-bold text-neutral-700 dark:text-neutral-200 shrink-0">
              {onlineConfigOpen ? 'Ocultar' : isHost ? 'Editar' : 'Ver'}
            </span>
          </button>

          {onlineConfigOpen && (
            <div className="p-3 border-t border-neutral-200 dark:border-neutral-800 max-h-72 overflow-y-auto native-scroll bg-white dark:bg-[#171717]">
              <PuebloConfigMenu
                config={lobbyCfg}
                capacity={10}
                actualCount={Math.max(online.room.playerCount, 4)}
                isOnline
                readOnly={!isHost}
                onChange={(patch) => {
                  online.sendAction({ type: 'pueblo:set_config', config: patch });
                }}
                onPreset={(preset) => {
                  online.sendAction({
                    type: 'pueblo:set_config',
                    config: buildPresetPatch(preset, 10),
                  });
                }}
              />
            </div>
          )}
        </div>
      ) : null;

      return (
        <OnlineRoomLobby
          gameId="pueblo"
          gameName="El Pueblo Duerme"
          subtitle="Sala temporal para 4–10 jugadores · Sin registro"
          connState={online.connState}
          room={online.room}
          errorMsg={online.errorMsg}
          onCreateRoom={online.createRoom}
          onJoinRoom={online.joinRoom}
          onLeaveRoom={online.leaveRoom}
          onStartRoom={online.startRoom}
          lobbyExtra={lobbyExtra}
        />
      );
    }

    const me = onlineState.players.find((p) => p.seat === onlineState.mySeat);
    const aliveMe = Boolean(me?.alive);
    const canNightAct =
      onlineState.phase === 'night' &&
      aliveMe &&
      !onlineState.myNightSubmitted &&
      (onlineState.myRole === 'wolf' ||
        onlineState.myRole === 'doctor' ||
        onlineState.myRole === 'seer' ||
        onlineState.myRole === 'witch');

    const isPendingHunter =
      onlineState.phase === 'hunter_revenge' &&
      onlineState.pendingHunterSeat === onlineState.mySeat;

    return (
      <div className="w-full h-full flex flex-col max-w-4xl mx-auto px-2.5 sm:px-6 pb-2 gap-2 overflow-y-auto native-scroll">
        <OnlineRoomBar
          gameId="pueblo"
          gameName="El Pueblo Duerme"
          room={online.room}
          onLeaveRoom={online.leaveRoom}
        />

        {/* Role & Phase Header */}
        <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {onlineState.phase === 'night'
                ? `Noche ${onlineState.dayNumber} · ${onlineState.timeLeft}s`
                : onlineState.phase === 'hunter_revenge'
                ? `Disparo del Cazador · ${onlineState.timeLeft}s`
                : onlineState.phase === 'day'
                ? `Día ${onlineState.dayNumber} · ${onlineState.timeLeft}s`
                : 'Partida finalizada'}
            </div>
            <div className="text-sm font-extrabold text-neutral-950 dark:text-white truncate">
              {hideRole ? 'Rol oculto' : `Tu rol: ${ROLE_LABELS[onlineState.myRole]}`}
              {!aliveMe && ' (Eliminado)'}
            </div>
            {!hideRole && (
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {buildRoleDescription(onlineState.myRole, onlineState.config)}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setHideRole((v) => !v)}
            className="min-h-[38px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-semibold shrink-0"
          >
            {hideRole ? 'Ver rol' : 'Ocultar'}
          </button>
        </div>

        <div className="shrink-0 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-3 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
          {onlineState.lastDawnText}
        </div>

        {/* Active Setup Summary Strip */}
        <div className="shrink-0 text-[11px] text-neutral-500 dark:text-neutral-400 px-1 truncate">
          Aldea ({onlineState.players.length}J): {summarizeConfig(onlineState.config, onlineState.players.length)}
          {!onlineState.config.revealRoleOnDeath && ' · Roles ocultos al morir'}
        </div>

        {onlineState.myRole === 'seer' && onlineState.seerFindings.length > 0 && (
          <div className="shrink-0 flex flex-wrap gap-1.5 text-[11px]">
            {onlineState.seerFindings.map((f) => (
              <span
                key={f.seat}
                className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-semibold"
              >
                Vidente: J{f.seat + 1} es {f.resultLabel}
              </span>
            ))}
          </div>
        )}

        {/* Witch Night Action Bar */}
        {canNightAct && onlineState.myRole === 'witch' && (
          <div className="shrink-0 rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#171717] p-3 space-y-2 text-xs">
            <div className="font-bold text-neutral-950 dark:text-white">
              Turno de la Bruja: elige tus pociones (opcional)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onlineState.witchHealRemaining ? (
                <button
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    setOnlineWitchHeal((v) => !v);
                  }}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold ${
                    onlineWitchHeal
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-300 dark:border-neutral-700'
                  }`}
                >
                  {onlineWitchHeal ? '✓ Poción de vida activa' : 'Usar poción de vida'}
                </button>
              ) : (
                <span className="text-[11px] text-neutral-400">Poción de vida agotada</span>
              )}

              {onlineState.witchPoisonRemaining && (
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {onlineWitchPoisonSeat !== null
                    ? `Veneno seleccionado: J${onlineWitchPoisonSeat + 1}`
                    : 'Toca "Envenenar" en un jugador si deseas eliminarlo'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                soundService.step();
                online.sendAction({
                  type: 'pueblo:night_action',
                  witchHeal: onlineWitchHeal,
                  witchPoisonSeat: onlineWitchPoisonSeat,
                });
              }}
              className="w-full min-h-[42px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
            >
              Confirmar noche de Bruja
            </button>
          </div>
        )}

        {/* Hunter Revenge Banner */}
        {onlineState.phase === 'hunter_revenge' && (
          <div className="shrink-0 rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-bold text-amber-950 dark:text-amber-200">
              {isPendingHunter
                ? '¡Has caído! Elige a un jugador para llevártelo con tu último disparo:'
                : onlineState.hunterReason || 'El Cazador está eligiendo su último disparo...'}
            </div>
            {isPendingHunter && (
              <button
                type="button"
                onClick={() => {
                  soundService.tap();
                  online.sendAction({ type: 'pueblo:hunter_shoot', targetSeat: 'skip' });
                }}
                className="min-h-[38px] px-3 rounded-xl border border-amber-400 dark:border-amber-600 font-bold"
              >
                No disparar
              </button>
            )}
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2">
          {/* Players Grid */}
          <div className="flex-1 min-h-[150px] overflow-y-auto native-scroll grid grid-cols-2 sm:grid-cols-3 gap-2 content-start">
            {onlineState.players.map((p) => {
              const isMe = p.seat === onlineState.mySeat;
              const doctorBlockedSelf =
                onlineState.myRole === 'doctor' &&
                !onlineState.config.doctorCanSelfHeal &&
                isMe;
              const doctorBlockedRepeat =
                onlineState.myRole === 'doctor' &&
                !onlineState.config.doctorRepeatTarget &&
                onlineState.lastDoctorTarget === p.seat;

              const validStandardNightTarget =
                canNightAct &&
                p.alive &&
                ((onlineState.myRole === 'wolf' && p.revealedRole !== 'wolf') ||
                  (onlineState.myRole === 'doctor' && !doctorBlockedSelf && !doctorBlockedRepeat) ||
                  (onlineState.myRole === 'seer' && !isMe));

              const validWitchPoison =
                canNightAct &&
                onlineState.myRole === 'witch' &&
                onlineState.witchPoisonRemaining &&
                p.alive &&
                !isMe;

              const validDayVote =
                onlineState.phase === 'day' && aliveMe && p.alive && me?.votedFor === null;

              const validHunterTarget = isPendingHunter && p.alive;

              return (
                <div
                  key={p.seat}
                  className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 text-xs ${
                    !p.alive
                      ? 'opacity-55 border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900'
                      : isMe
                      ? 'border-neutral-900 dark:border-white bg-white dark:bg-[#1a1a1a]'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717]'
                  }`}
                >
                  <div>
                    <div className="font-bold text-neutral-950 dark:text-white">
                      J{p.seat + 1} {isMe ? '(Tú)' : ''}
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {!p.alive
                        ? `Muerto (${p.revealedRole ? ROLE_LABELS[p.revealedRole] : 'Rol oculto'})`
                        : p.revealedRole
                        ? ROLE_LABELS[p.revealedRole]
                        : 'Vivo'}
                    </div>
                    {doctorBlockedRepeat && p.alive && canNightAct && (
                      <div className="text-[10px] text-amber-600 dark:text-amber-400">
                        Protegido anoche
                      </div>
                    )}
                  </div>

                  {validStandardNightTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'pueblo:night_action', targetSeat: p.seat });
                      }}
                      className="min-h-[38px] rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-bold"
                    >
                      {onlineState.myRole === 'wolf'
                        ? 'Atacar'
                        : onlineState.myRole === 'doctor'
                        ? 'Proteger'
                        : 'Investigar'}
                    </button>
                  )}

                  {validWitchPoison && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setOnlineWitchPoisonSeat((prev) => (prev === p.seat ? null : p.seat));
                      }}
                      className={`min-h-[38px] rounded-lg text-[11px] font-bold border ${
                        onlineWitchPoisonSeat === p.seat
                          ? 'bg-red-600 border-red-600 text-white'
                          : 'border-neutral-300 dark:border-neutral-700'
                      }`}
                    >
                      {onlineWitchPoisonSeat === p.seat ? '✓ Envenenar' : 'Envenenar'}
                    </button>
                  )}

                  {validHunterTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'pueblo:hunter_shoot', targetSeat: p.seat });
                      }}
                      className="min-h-[38px] rounded-lg bg-red-600 text-white text-[11px] font-bold"
                    >
                      Disparar
                    </button>
                  )}

                  {validDayVote && (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        online.sendAction({ type: 'pueblo:vote', targetSeat: p.seat });
                      }}
                      className="min-h-[38px] rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-bold"
                    >
                      Votar linchar
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Village Chat & Controls */}
          <div className="shrink-0 lg:w-64 h-36 sm:h-44 lg:h-auto flex flex-col rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto native-scroll p-2.5 space-y-1 text-xs">
              {onlineState.chat.map((c) => (
                <div
                  key={c.id}
                  className={
                    c.system
                      ? 'font-semibold text-neutral-500 dark:text-neutral-400'
                      : 'text-neutral-900 dark:text-neutral-100'
                  }
                >
                  {c.seat !== null && <span className="font-bold">J{c.seat + 1}: </span>}
                  {c.text}
                </div>
              ))}
            </div>

            {onlineState.phase === 'day' && aliveMe && (
              <div className="p-2 border-t border-neutral-100 dark:border-neutral-800 space-y-1.5">
                {onlineState.myRole === 'mayor' && onlineState.config.mayorDoubleVote && (
                  <div className="text-[10px] font-bold text-center text-neutral-600 dark:text-neutral-300">
                    Poder de Alcalde: tu voto vale ×2
                  </div>
                )}
                {me?.votedFor === null && (
                  <button
                    type="button"
                    onClick={() => {
                      soundService.tap();
                      online.sendAction({ type: 'pueblo:vote', targetSeat: 'skip' });
                    }}
                    className="w-full min-h-[36px] rounded-lg border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold"
                  >
                    Omitir voto del día
                  </button>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    online.sendAction({ type: 'pueblo:chat', text: chatInput });
                    setChatInput('');
                  }}
                  className="flex gap-1"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Debate del pueblo..."
                    className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-neutral-50 dark:bg-[#111] border border-neutral-200 dark:border-neutral-700 text-xs"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                  >
                    Ok
                  </button>
                </form>
              </div>
            )}

            {onlineState.phase === 'finished' && (
              <div className="p-2.5 border-t border-neutral-100 dark:border-neutral-800 text-center space-y-2">
                <div className="text-xs font-extrabold">
                  {onlineState.winnerSide === 'town' ? '¡Gana el Pueblo!' : '¡Ganan los Lobos!'}
                </div>
                <button
                  type="button"
                  onClick={() => online.sendAction({ type: 'room:rematch' })}
                  className="w-full min-h-[40px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                >
                  {onlineState.myRematchVoted ? `Esperando (${onlineState.rematchVotes})` : 'Revancha'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------- LOCAL PASS-AND-PLAY MODE ----------------
  const updateLocalConfig = (patch: Partial<PuebloConfig>) => {
    setLocalConfig((prev) => {
      const next = normalizePuebloConfig({ ...prev, ...patch }, localCount);
      setLocal((l) =>
        l.phase === 'setup' ? createLocalSetupState(localCount, next) : l
      );
      return next;
    });
  };

  const applyLocalPreset = (preset: 'classic' | 'chaos' | 'mystery') => {
    const next = normalizePuebloConfig(buildPresetPatch(preset, localCount), localCount);
    setLocalConfig(next);
    setLocal(createLocalSetupState(localCount, next));
  };

  const advanceLocalNight = (patch: Partial<LocalPuebloState>) => {
    setLocal((prev) => {
      const merged: LocalPuebloState = { ...prev, ...patch };
      let nextIdx = merged.turnCursor + 1;
      while (nextIdx < merged.count && !merged.alive[nextIdx]) nextIdx++;
      if (nextIdx >= merged.count) {
        // Dawn resolution
        const alive = [...merged.alive];
        const cfg = merged.config;
        const wolfTarget = merged.wolfTarget;
        const doctorSaved = wolfTarget !== null && wolfTarget === merged.doctorTarget;
        const witchSaved =
          wolfTarget !== null && !doctorSaved && merged.witchUseHeal && merged.witchHealLeft;

        let witchHealLeft = merged.witchHealLeft;
        let witchPoisonLeft = merged.witchPoisonLeft;
        if (merged.witchUseHeal && witchHealLeft && wolfTarget !== null) {
          witchHealLeft = false;
        }

        const deaths: number[] = [];
        if (wolfTarget !== null && !doctorSaved && !witchSaved && alive[wolfTarget]) {
          alive[wolfTarget] = false;
          deaths.push(wolfTarget);
        }
        if (
          merged.witchPoisonTarget !== null &&
          witchPoisonLeft &&
          alive[merged.witchPoisonTarget]
        ) {
          witchPoisonLeft = false;
          alive[merged.witchPoisonTarget] = false;
          if (!deaths.includes(merged.witchPoisonTarget)) {
            deaths.push(merged.witchPoisonTarget);
          }
        }

        let msg = 'Amanece sin víctimas en el pueblo.';
        if (deaths.length > 0) {
          msg = `Anoche murió ${deaths
            .map((d) => formatLocalVictim(d, merged.roles, cfg))
            .join(' y ')}.`;
        } else if (doctorSaved) {
          msg = '¡El Médico salvó a la víctima esta noche!';
        } else if (witchSaved) {
          msg = '¡La Bruja salvó a la víctima con su poción de vida!';
        }

        if (cfg.hunterRevenge) {
          const deadHunter = deaths.find((d) => merged.roles[d] === 'hunter');
          if (deadHunter !== undefined) {
            return {
              ...merged,
              alive,
              lastDoctorTarget: merged.doctorTarget,
              witchHealLeft,
              witchPoisonLeft,
              witchUseHeal: false,
              witchPoisonTarget: null,
              phase: 'hunter_revenge',
              pendingHunterSeat: deadHunter,
              hunterResumeTo: 'day_vote',
              dawnMsg: msg,
              peekVisible: false,
              seerResult: null,
            };
          }
        }

        const wolves = alive.filter((a, i) => a && merged.roles[i] === 'wolf').length;
        const others = alive.filter((a, i) => a && merged.roles[i] !== 'wolf').length;
        if (wolves === 0 || wolves >= others) {
          const side = wolves === 0 ? 'town' : 'wolves';
          recordStats(side === 'town');
          return {
            ...merged,
            alive,
            lastDoctorTarget: merged.doctorTarget,
            witchHealLeft,
            witchPoisonLeft,
            witchUseHeal: false,
            witchPoisonTarget: null,
            phase: 'finished',
            winnerSide: side,
            dawnMsg: msg,
            peekVisible: false,
            seerResult: null,
          };
        }
        return {
          ...merged,
          alive,
          lastDoctorTarget: merged.doctorTarget,
          witchHealLeft,
          witchPoisonLeft,
          witchUseHeal: false,
          witchPoisonTarget: null,
          phase: 'day_vote',
          dawnMsg: msg,
          peekVisible: false,
          seerResult: null,
        };
      }
      return {
        ...merged,
        turnCursor: nextIdx,
        peekVisible: false,
        seerResult: null,
      };
    });
  };

  const activeSeat = local.turnCursor;
  const activeRole = local.roles[activeSeat] || 'villager';

  const mayorAlive = local.alive.some(
    (a, i) => a && local.roles[i] === 'mayor' && local.config.mayorDoubleVote
  );

  return (
    <div className="w-full h-full flex flex-col max-w-2xl mx-auto px-3 sm:px-6 py-2 gap-3 overflow-y-auto native-scroll">
      {/* Top Bar: Players & Config shortcut */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-2.5 sm:p-3">
        <div className="flex items-center gap-1 overflow-x-auto max-w-full">
          {[4, 5, 6, 7, 8, 9, 10].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                soundService.tap();
                setLocalCount(n);
                const nextCfg = normalizePuebloConfig(localConfig, n);
                setLocalConfig(nextCfg);
                setLocal(createLocalSetupState(n, nextCfg));
              }}
              className={`h-9 px-2.5 rounded-xl text-xs font-bold shrink-0 ${
                localCount === n
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {n}J
            </button>
          ))}
        </div>

        {local.phase !== 'setup' && (
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              setLocal(createLocalSetupState(localCount, localConfig));
            }}
            className="min-h-[36px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
          >
            Configurar roles
          </button>
        )}
      </div>

      {/* SETUP / CONFIGURATION MENU */}
      {local.phase === 'setup' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-neutral-950 dark:text-white">
                Configurar partida · {localCount} jugadores
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {summarizeConfig(localConfig, localCount)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundService.step();
                setLocal(startLocalPueblo(localCount, localConfig));
              }}
              className="min-h-[44px] px-5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs sm:text-sm font-bold hover:opacity-90 active:scale-[0.98]"
            >
              Comenzar partida
            </button>
          </div>

          <PuebloConfigMenu
            config={localConfig}
            capacity={localCount}
            onChange={updateLocalConfig}
            onPreset={applyLocalPreset}
          />

          <button
            type="button"
            onClick={() => {
              soundService.step();
              setLocal(startLocalPueblo(localCount, localConfig));
            }}
            className="w-full min-h-[46px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-sm font-bold hover:opacity-90 active:scale-[0.98]"
          >
            Repartir roles y empezar Noche 1
          </button>
        </div>
      )}

      {/* NIGHT PASS-AND-PLAY */}
      {local.phase === 'night_pass' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-5 text-center space-y-4">
          <div className="text-xs font-semibold text-neutral-500">
            Noche {local.dayNumber} · {summarizeConfig(local.config, local.count)}
          </div>
          <h2 className="text-xl font-extrabold text-neutral-950 dark:text-white">
            Jugador {activeSeat + 1}
          </h2>
          {!local.peekVisible ? (
            <button
              type="button"
              onClick={() => {
                soundService.tap();
                setLocal((p) => ({ ...p, peekVisible: true }));
              }}
              className="w-full min-h-[46px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
            >
              Ver mi rol y actuar en secreto
            </button>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-neutral-100 dark:bg-neutral-900 p-3 space-y-1">
                <div className="font-extrabold text-sm text-neutral-950 dark:text-white">
                  Rol: {ROLE_LABELS[activeRole]}
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {buildRoleDescription(activeRole, local.config)}
                </div>
              </div>

              {activeRole === 'villager' || activeRole === 'hunter' || activeRole === 'mayor' ? (
                <button
                  type="button"
                  onClick={() => advanceLocalNight({})}
                  className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                >
                  Ocultar y dormir
                </button>
              ) : activeRole === 'witch' ? (
                <div className="space-y-2.5 text-left">
                  {local.witchHealLeft ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundService.tap();
                        setLocal((p) => ({ ...p, witchUseHeal: !p.witchUseHeal }));
                      }}
                      className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-bold ${
                        local.witchUseHeal
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-neutral-300 dark:border-neutral-700'
                      }`}
                    >
                      {local.witchUseHeal
                        ? '✓ Usar Poción de Vida esta noche'
                        : 'Activar Poción de Vida (salva víctima de Lobos)'}
                    </button>
                  ) : (
                    <div className="text-[11px] text-neutral-400 text-center">
                      Poción de vida ya utilizada
                    </div>
                  )}

                  {local.witchPoisonLeft ? (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-neutral-500 text-center">
                        Poción de Veneno (opcional):
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {local.alive.map((isAlive, idx) =>
                          isAlive && idx !== activeSeat ? (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                soundService.tap();
                                setLocal((p) => ({
                                  ...p,
                                  witchPoisonTarget: p.witchPoisonTarget === idx ? null : idx,
                                }));
                              }}
                              className={`min-h-[40px] rounded-xl border text-xs font-bold ${
                                local.witchPoisonTarget === idx
                                  ? 'border-red-600 bg-red-600 text-white'
                                  : 'border-neutral-300 dark:border-neutral-700'
                              }`}
                            >
                              {local.witchPoisonTarget === idx
                                ? `✓ Envenenar J${idx + 1}`
                                : `J${idx + 1}`}
                            </button>
                          ) : null
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-neutral-400 text-center">
                      Poción de veneno ya utilizada
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      soundService.step();
                      advanceLocalNight({});
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                  >
                    Confirmar y pasar móvil
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {activeRole === 'wolf' && local.wolfTarget !== null && (
                    <div className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                      Otro Lobo marcó a J{local.wolfTarget + 1} (puedes mantener o cambiar)
                    </div>
                  )}
                  {activeRole === 'doctor' &&
                    !local.config.doctorRepeatTarget &&
                    local.lastDoctorTarget !== null && (
                      <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        Anoche protegiste a J{local.lastDoctorTarget + 1} (no puedes repetir)
                      </div>
                    )}
                  {local.seerResult && (
                    <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {local.seerResult}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    {local.alive.map((isAlive, idx) => {
                      if (!isAlive) return null;
                      if (activeRole === 'seer' && idx === activeSeat) return null;
                      if (activeRole === 'wolf' && local.roles[idx] === 'wolf') return null;
                      if (
                        activeRole === 'doctor' &&
                        !local.config.doctorCanSelfHeal &&
                        idx === activeSeat
                      ) {
                        return null;
                      }
                      if (
                        activeRole === 'doctor' &&
                        !local.config.doctorRepeatTarget &&
                        local.lastDoctorTarget === idx
                      ) {
                        return null;
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={activeRole === 'seer' && local.seerResult !== null}
                          onClick={() => {
                            soundService.step();
                            if (activeRole === 'wolf') advanceLocalNight({ wolfTarget: idx });
                            else if (activeRole === 'doctor') advanceLocalNight({ doctorTarget: idx });
                            else if (activeRole === 'seer') {
                              setLocal((p) => {
                                const targetRole = p.roles[idx];
                                const label =
                                  p.config.seerMode === 'team_only'
                                    ? targetRole === 'wolf'
                                      ? 'Lobo'
                                      : 'Pueblo'
                                    : ROLE_LABELS[targetRole];
                                return {
                                  ...p,
                                  seerResult: `J${idx + 1} es ${label}`,
                                };
                              });
                            }
                          }}
                          className="min-h-[40px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold disabled:opacity-50"
                        >
                          J{idx + 1}
                        </button>
                      );
                    })}
                  </div>

                  {local.seerResult && (
                    <button
                      type="button"
                      onClick={() => advanceLocalNight({})}
                      className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
                    >
                      Ocultar y pasar móvil
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* HUNTER REVENGE PHASE (LOCAL) */}
      {local.phase === 'hunter_revenge' && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#171717] p-5 space-y-4">
          <div className="text-center space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Último disparo del Cazador
            </div>
            <h3 className="text-base font-bold text-neutral-950 dark:text-white">
              {local.dawnMsg}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              J{(local.pendingHunterSeat ?? 0) + 1} (Cazador) ha caído y puede eliminar a otro jugador:
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {local.alive.map((isAlive, idx) =>
              isAlive ? (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    soundService.step();
                    setLocal((p) => {
                      const alive = p.alive.map((a, i) => (i === idx ? false : a));
                      const shotMsg = `¡Último disparo del Cazador! ${formatLocalVictim(
                        idx,
                        p.roles,
                        p.config
                      )} cayó.`;
                      const wolves = alive.filter((a, i) => a && p.roles[i] === 'wolf').length;
                      const others = alive.filter((a, i) => a && p.roles[i] !== 'wolf').length;
                      if (wolves === 0 || wolves >= others) {
                        const side = wolves === 0 ? 'town' : 'wolves';
                        recordStats(side === 'town');
                        return {
                          ...p,
                          alive,
                          phase: 'finished',
                          winnerSide: side,
                          pendingHunterSeat: null,
                          dawnMsg: shotMsg,
                        };
                      }
                      if (p.hunterResumeTo === 'night_pass') {
                        const firstAlive = alive.findIndex(Boolean);
                        return {
                          ...p,
                          alive,
                          phase: 'night_pass',
                          dayNumber: p.dayNumber + 1,
                          turnCursor: Math.max(0, firstAlive),
                          wolfTarget: null,
                          doctorTarget: null,
                          pendingHunterSeat: null,
                          dawnMsg: shotMsg,
                        };
                      }
                      return {
                        ...p,
                        alive,
                        phase: 'day_vote',
                        pendingHunterSeat: null,
                        dawnMsg: shotMsg,
                      };
                    });
                  }}
                  className="min-h-[42px] rounded-xl border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300"
                >
                  Disparar a J{idx + 1}
                </button>
              ) : null
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              soundService.tap();
              setLocal((p) => {
                const wolves = p.alive.filter((a, i) => a && p.roles[i] === 'wolf').length;
                const others = p.alive.filter((a, i) => a && p.roles[i] !== 'wolf').length;
                if (wolves === 0 || wolves >= others) {
                  const side = wolves === 0 ? 'town' : 'wolves';
                  recordStats(side === 'town');
                  return {
                    ...p,
                    phase: 'finished',
                    winnerSide: side,
                    pendingHunterSeat: null,
                  };
                }
                if (p.hunterResumeTo === 'night_pass') {
                  const firstAlive = p.alive.findIndex(Boolean);
                  return {
                    ...p,
                    phase: 'night_pass',
                    dayNumber: p.dayNumber + 1,
                    turnCursor: Math.max(0, firstAlive),
                    wolfTarget: null,
                    doctorTarget: null,
                    pendingHunterSeat: null,
                  };
                }
                return {
                  ...p,
                  phase: 'day_vote',
                  pendingHunterSeat: null,
                };
              });
            }}
            className="w-full min-h-[42px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
          >
            Caer sin disparar
          </button>
        </div>
      )}

      {/* DAY VOTE (LOCAL) */}
      {local.phase === 'day_vote' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-5 space-y-4">
          <div className="text-center space-y-1">
            <div className="text-xs font-semibold text-neutral-500">Día {local.dayNumber}</div>
            <h3 className="text-base font-bold">{local.dawnMsg}</h3>
            <p className="text-xs text-neutral-500">
              Debatid y expulsad a un sospechoso (o pasad a la noche):
            </p>
            {mayorAlive && (
              <p className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                Alcalde en juego: su voto vale doble (×2) en el debate.
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {local.alive.map((isAlive, idx) =>
              isAlive ? (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    soundService.tap();
                    const alive = local.alive.map((a, i) => (i === idx ? false : a));
                    const lynchMsg = `${formatLocalVictim(
                      idx,
                      local.roles,
                      local.config
                    )} fue expulsado.`;
                    if (local.roles[idx] === 'hunter' && local.config.hunterRevenge) {
                      setLocal((p) => ({
                        ...p,
                        alive,
                        phase: 'hunter_revenge',
                        pendingHunterSeat: idx,
                        hunterResumeTo: 'night_pass',
                        dawnMsg: lynchMsg,
                      }));
                      return;
                    }
                    const wolves = alive.filter((a, i) => a && local.roles[i] === 'wolf').length;
                    const others = alive.filter((a, i) => a && local.roles[i] !== 'wolf').length;
                    if (wolves === 0 || wolves >= others) {
                      const side = wolves === 0 ? 'town' : 'wolves';
                      recordStats(side === 'town');
                      setLocal((p) => ({
                        ...p,
                        alive,
                        phase: 'finished',
                        winnerSide: side,
                        dawnMsg: lynchMsg,
                      }));
                    } else {
                      const firstAlive = alive.findIndex(Boolean);
                      setLocal((p) => ({
                        ...p,
                        alive,
                        phase: 'night_pass',
                        dayNumber: p.dayNumber + 1,
                        turnCursor: Math.max(0, firstAlive),
                        wolfTarget: null,
                        doctorTarget: null,
                        dawnMsg: lynchMsg,
                      }));
                    }
                  }}
                  className="min-h-[42px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold"
                >
                  Linchar J{idx + 1}
                </button>
              ) : null
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              const firstAlive = local.alive.findIndex(Boolean);
              setLocal((p) => ({
                ...p,
                phase: 'night_pass',
                dayNumber: p.dayNumber + 1,
                turnCursor: Math.max(0, firstAlive),
                wolfTarget: null,
                doctorTarget: null,
              }));
            }}
            className="w-full min-h-[42px] rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
          >
            Nadie muere hoy → Caer la noche
          </button>
        </div>
      )}

      {/* FINISHED (LOCAL) */}
      {local.phase === 'finished' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] p-6 text-center space-y-3">
          <h3 className="text-lg font-extrabold">
            {local.winnerSide === 'town' ? '¡Gana el Pueblo!' : '¡Ganan los Lobos!'}
          </h3>
          <p className="text-xs text-neutral-500">{local.dawnMsg}</p>
          <div className="flex flex-wrap justify-center gap-1.5 text-[11px]">
            {local.roles.map((r, i) => (
              <span key={i} className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 font-semibold">
                J{i + 1}: {ROLE_LABELS[r]}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setLocal(startLocalPueblo(localCount, localConfig))}
              className="min-h-[44px] px-5 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold"
            >
              Repetir misma config
            </button>
            <button
              type="button"
              onClick={() => setLocal(createLocalSetupState(localCount, localConfig))}
              className="min-h-[44px] px-4 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold"
            >
              Cambiar roles y poderes
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
