import React, { useRef, useState } from 'react';

export type SheetHeight = 'min' | 'mid' | 'full';

interface MobileBottomSheetProps {
  height: SheetHeight;
  onChangeHeight: (h: SheetHeight) => void;
  title: string;
  meta: string;
  hidden?: boolean;
  children: React.ReactNode;
}

export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  height,
  onChangeHeight,
  title,
  meta,
  hidden = false,
  children,
}) => {
  const dragStartY = useRef<number | null>(null);
  const [draggingDelta, setDraggingDelta] = useState(0);

  const cycleHeight = () => {
    if (height === 'min') onChangeHeight('mid');
    else if (height === 'mid') onChangeHeight('full');
    else onChangeHeight('min');
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    dragStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartY.current === null) return;
    const delta = e.touches[0].clientY - dragStartY.current;
    setDraggingDelta(Math.max(-180, Math.min(180, delta)));
  };

  const handleTouchEnd = () => {
    if (dragStartY.current === null) return;
    const delta = draggingDelta;
    dragStartY.current = null;
    setDraggingDelta(0);

    if (delta < -40) {
      if (height === 'min') onChangeHeight('mid');
      else if (height === 'mid') onChangeHeight('full');
    } else if (delta > 40) {
      if (height === 'full') onChangeHeight('mid');
      else if (height === 'mid') onChangeHeight('min');
    }
  };

  const getTranslateY = (): string => {
    if (hidden) return 'translateY(calc(100% + 120px))';
    if (height === 'full') return 'translateY(0%)';
    if (height === 'mid') return 'translateY(42%)';
    return 'translateY(calc(100% - 46px))';
  };

  return (
    <div
      aria-hidden={hidden}
      className={`lg:hidden fixed inset-x-0 z-30 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] h-[78dvh] rounded-t-3xl bg-white/95 dark:bg-[#171717]/95 backdrop-blur-xl shadow-2xl border-t border-neutral-200 dark:border-neutral-800 flex flex-col will-change-transform transition-opacity duration-200 ${
        hidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        transform:
          draggingDelta && !hidden
            ? `translateY(calc(${height === 'full' ? '0%' : height === 'mid' ? '42%' : '100% - 46px'} + ${draggingDelta}px))`
            : getTranslateY(),
        transition: draggingDelta && !hidden ? 'none' : 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease',
      }}
    >
      <button
        type="button"
        onClick={cycleHeight}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        aria-label="Desplegar o contraer panel"
        className="w-full shrink-0 px-5 pt-2 pb-2.5 flex flex-col items-center border-b border-neutral-100 dark:border-neutral-800/80 touch-none"
      >
        <div className="h-1.5 w-11 rounded-full bg-neutral-300 dark:bg-neutral-700 mb-2" />
        <div className="w-full flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
            {title}
          </span>
          <span className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400 shrink-0">
            {meta}
          </span>
        </div>
      </button>

      <div className="flex-1 overflow-y-auto native-scroll pb-4">{children}</div>
    </div>
  );
};
