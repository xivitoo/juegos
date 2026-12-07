import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseTurnTimerOptions {
  enabled: boolean;
  isTurnActive: boolean;
  turnKey: string | number;
  strikeKey?: string | number;
  durationSec: number;
  resetKey: string | number;
  onTimeout: () => void;
  onForfeit: () => void;
}

export interface TurnTimerState {
  remainingSec: number;
  totalSec: number;
  missedCount: number;
  maxMissed: number;
  isActive: boolean;
  registerAction: () => void;
}

export function useTurnTimer({
  enabled,
  isTurnActive,
  turnKey,
  strikeKey = 'default',
  durationSec,
  resetKey,
  onTimeout,
  onForfeit,
}: UseTurnTimerOptions): TurnTimerState {
  const [remainingSec, setRemainingSec] = useState<number>(durationSec);
  const [missedMap, setMissedMap] = useState<Record<string, number>>({});

  const onTimeoutRef = useRef(onTimeout);
  const onForfeitRef = useRef(onForfeit);
  onTimeoutRef.current = onTimeout;
  onForfeitRef.current = onForfeit;

  const missedMapRef = useRef<Record<string, number>>({});
  const justTimedOutRef = useRef(false);
  const forfeitedRef = useRef(false);
  const prevRef = useRef({
    resetKey,
    turnKey,
    strikeKey: String(strikeKey),
    isTurnActive,
  });

  const activeStrikeKey = String(strikeKey);

  // Full reset when match restarts / mode changes
  useEffect(() => {
    missedMapRef.current = {};
    justTimedOutRef.current = false;
    forfeitedRef.current = false;
    prevRef.current = {
      resetKey,
      turnKey,
      strikeKey: activeStrikeKey,
      isTurnActive,
    };
    setMissedMap({});
    setRemainingSec(durationSec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, durationSec]);

  // Detect turn transitions / manual actions vs timeout transitions
  useEffect(() => {
    const prev = prevRef.current;
    const turnChanged = prev.turnKey !== turnKey;
    const activeChanged = prev.isTurnActive !== isTurnActive;
    const strikeChanged = prev.strikeKey !== activeStrikeKey;

    if (!turnChanged && !activeChanged && !strikeChanged) return;

    if (enabled && prev.isTurnActive) {
      if (justTimedOutRef.current) {
        justTimedOutRef.current = false;
      } else {
        // Player acted manually before timer expired -> reset strikes for that seat
        if ((missedMapRef.current[prev.strikeKey] ?? 0) !== 0) {
          missedMapRef.current = {
            ...missedMapRef.current,
            [prev.strikeKey]: 0,
          };
          setMissedMap({ ...missedMapRef.current });
        }
      }
    } else if (!enabled) {
      justTimedOutRef.current = false;
    }

    prevRef.current = {
      resetKey,
      turnKey,
      strikeKey: activeStrikeKey,
      isTurnActive,
    };
    setRemainingSec(durationSec);
  }, [enabled, isTurnActive, turnKey, activeStrikeKey, durationSec, resetKey]);

  const registerAction = useCallback(() => {
    justTimedOutRef.current = false;
    if ((missedMapRef.current[activeStrikeKey] ?? 0) !== 0) {
      missedMapRef.current = {
        ...missedMapRef.current,
        [activeStrikeKey]: 0,
      };
      setMissedMap({ ...missedMapRef.current });
    }
    setRemainingSec(durationSec);
  }, [activeStrikeKey, durationSec]);

  // 1-second authoritative tick while turn is active
  useEffect(() => {
    if (!enabled || !isTurnActive || forfeitedRef.current) return;

    const id = window.setInterval(() => {
      if (forfeitedRef.current) return;

      setRemainingSec((prev) => {
        if (prev > 1) return prev - 1;

        const key = String(strikeKey);
        const nextMissed = (missedMapRef.current[key] ?? 0) + 1;
        missedMapRef.current = {
          ...missedMapRef.current,
          [key]: nextMissed,
        };
        setMissedMap({ ...missedMapRef.current });

        if (nextMissed >= 2) {
          forfeitedRef.current = true;
          window.setTimeout(() => onForfeitRef.current(), 0);
          return 0;
        }

        justTimedOutRef.current = true;
        window.setTimeout(() => onTimeoutRef.current(), 0);
        return durationSec;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [enabled, isTurnActive, strikeKey, durationSec]);

  return {
    remainingSec,
    totalSec: durationSec,
    missedCount: missedMap[activeStrikeKey] ?? 0,
    maxMissed: 2,
    isActive: enabled && isTurnActive,
    registerAction,
  };
}
