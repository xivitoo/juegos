import React, { useCallback, useEffect, useRef, useState } from 'react';
import { IconClose, IconKofiCup } from './Icons';
import { soundService } from '../services/soundService';

export const KOFI_DONATION_URL = 'https://ko-fi.com/U1D02BMLEE';
const INITIAL_DELAY_MS = 120_000; // 2 minutos
const REPEAT_DELAY_MS = 600_000; // 10 minutos

interface KofiDonationToastProps {
  hidden?: boolean;
}

export const KofiDonationToast: React.FC<KofiDonationToastProps> = ({ hidden = false }) => {
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  const nextDueAtRef = useRef<number>(Date.now() + INITIAL_DELAY_MS);
  const timerRef = useRef<number | null>(null);

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const showNotification = useCallback(() => {
    clearScheduledTimer();
    visibleRef.current = true;
    setVisible(true);
  }, [clearScheduledTimer]);

  const scheduleNext = useCallback(
    (delayMs: number) => {
      clearScheduledTimer();
      const clampedDelay = Math.max(0, delayMs);
      nextDueAtRef.current = Date.now() + clampedDelay;
      timerRef.current = window.setTimeout(() => {
        if (document.visibilityState === 'visible') {
          showNotification();
        }
      }, clampedDelay);
    },
    [clearScheduledTimer, showNotification]
  );

  useEffect(() => {
    scheduleNext(INITIAL_DELAY_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || visibleRef.current) return;
      const remaining = nextDueAtRef.current - Date.now();
      if (remaining <= 0) {
        showNotification();
      } else {
        scheduleNext(remaining);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearScheduledTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearScheduledTimer, scheduleNext, showNotification]);

  const handleDismiss = () => {
    soundService.tap();
    visibleRef.current = false;
    setVisible(false);
    scheduleNext(REPEAT_DELAY_MS);
  };

  const handleDonateInteract = () => {
    soundService.tap();
    visibleRef.current = false;
    setVisible(false);
    scheduleNext(REPEAT_DELAY_MS);
  };

  if (!visible) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Aviso de apoyo al proyecto"
      aria-hidden={hidden}
      className={`fixed right-3.5 left-3.5 sm:left-auto sm:right-5 sm:w-[344px] bottom-[calc(118px+env(safe-area-inset-bottom,0px))] lg:bottom-20 z-50 md-transition ${
        hidden ? 'opacity-0 pointer-events-none translate-y-3' : 'opacity-100 translate-y-0'
      }`}
    >
      <div className="rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/50 shadow-lg p-4 text-[var(--md-on-surface)]">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 shrink-0 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center">
            <IconKofiCup className="w-5 h-5" />
          </div>

          <div className="flex-1 min-w-0 pt-0.5">
            <p className="text-xs font-bold tracking-tight text-[var(--md-on-surface)]">
              ¿Disfrutas de Juegos by XivIoT?
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
              Proyecto gratuito, sin anuncios ni registros. Si te resulta útil, puedes invitarme a un café en Ko-fi.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Cerrar notificación de donación"
            className="h-11 w-11 min-h-[44px] min-w-[44px] -mt-1.5 -mr-1.5 shrink-0 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleDismiss}
            className="min-h-[44px] px-4 rounded-full text-xs font-semibold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            Ahora no
          </button>

          <a
            href={KOFI_DONATION_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleDonateInteract}
            className="min-h-[44px] px-5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:opacity-90 text-xs font-semibold inline-flex items-center justify-center gap-2 md-transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
          >
            <IconKofiCup className="w-4 h-4 shrink-0" />
            <span>Donación</span>
          </a>
        </div>
      </div>
    </aside>
  );
};
