import React, { useEffect, useRef, useState } from 'react';
import { WatchPreset } from '../types/music';

interface DesktopStudioFrameProps {
  preset: WatchPreset;
  onCrownPress: () => void;
  children: React.ReactNode;
}

function emitCrownRotary(volDelta: number, scrollDelta: number) {
  window.dispatchEvent(
    new CustomEvent('watch-rotary', {
      detail: {
        delta: volDelta,
        volDelta,
        scrollDelta,
        source: 'crown',
        mode: 'auto',
      },
    }),
  );
}

export const DesktopStudioFrame: React.FC<DesktopStudioFrameProps> = ({
  preset,
  onCrownPress,
  children,
}) => {
  const crownRef = useRef<HTMLButtonElement | null>(null);
  const [grooveOffset, setGrooveOffset] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragRef = useRef<{ lastY: number; moved: boolean } | null>(null);

  const flashSpin = () => {
    setSpinning(true);
    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => setSpinning(false), 360);
  };

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  // Native non-passive wheel listener so e.preventDefault() actually stops outer page scrolling
  useEffect(() => {
    const el = crownRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (raw === 0) return;
      // Scrolling wheel UP (raw < 0): volume UP (+1), list scroll UP (-1)
      // Scrolling wheel DOWN (raw > 0): volume DOWN (-1), list scroll DOWN (+1)
      const scrollStep = raw > 0 ? 1 : -1;
      const volStep = -scrollStep;
      setGrooveOffset((v) => (v + (raw > 0 ? 4 : -4)) % 12);
      flashSpin();
      emitCrownRotary(volStep, scrollStep);
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  const handleCrownPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { lastY: e.clientY, moved: false };
  };

  const handleCrownPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragRef.current;
    if (!state) return;
    const dy = e.clientY - state.lastY;
    if (Math.abs(dy) >= 8) {
      state.moved = true;
      state.lastY = e.clientY;
      // Dragging crown UP (dy < 0): volume UP (+1), list scroll UP (-1)
      // Dragging crown DOWN (dy > 0): volume DOWN (-1), list scroll DOWN (+1)
      const scrollStep = dy > 0 ? 1 : -1;
      const volStep = -scrollStep;
      setGrooveOffset((v) => (v + (dy > 0 ? 4 : -4)) % 12);
      flashSpin();
      emitCrownRotary(volStep, scrollStep);
    }
  };

  const handleCrownPointerUp = () => {
    const wasMoved = Boolean(dragRef.current?.moved);
    dragRef.current = null;
    if (!wasMoved) onCrownPress();
  };

  return (
    <div className="w-screen h-[100dvh] bg-[#060608] text-white overflow-y-auto flex items-center justify-center p-6">
      {/* Centered Live Interactive Smartwatch Hardware Frame */}
      <div className="relative flex flex-col items-center shrink-0">
        {/* Top watch strap stub */}
        <div
          className="bg-zinc-900 border-x border-t border-white/10 rounded-t-3xl transition-all duration-300"
          style={{
            width: preset.round ? 148 : Math.round(preset.width * 0.56),
            height: 44,
          }}
        />

        <div className="relative flex items-center">
          {/* Bezel chassis */}
          <div
            className="relative bg-[#151519] border border-white/20 p-[12px] shadow-[0_30px_80px_rgba(0,0,0,0.85)] transition-all duration-300"
            style={{
              borderRadius: preset.round ? preset.radius + 14 : preset.radius + 12,
            }}
          >
            {/* Actual Watch Screen Viewport */}
            <div
              className="relative overflow-hidden bg-black border border-white/10 transition-all duration-300"
              style={{
                width: preset.width,
                height: preset.height,
                borderRadius: preset.radius,
              }}
            >
              {children}
            </div>
          </div>

          {/* Interactive Rotatable Digital Crown (scroll/drag to rotate, tap to return Home) */}
          <button
            ref={crownRef}
            type="button"
            onPointerDown={handleCrownPointerDown}
            onPointerMove={handleCrownPointerMove}
            onPointerUp={handleCrownPointerUp}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
            title="Núm xoay · Cuộn/kéo lên xuống để chỉnh âm lượng hoặc cuộn nhạc · Bấm để về Phát"
            aria-label="Núm xoay đồng hồ"
            className={`relative w-3.5 h-14 -ml-[1px] rounded-r-md bg-gradient-to-b from-zinc-500 via-zinc-300 to-zinc-600 border-y border-r hover:brightness-110 active:scale-y-95 transition-all cursor-ns-resize overflow-visible touch-none ${
              spinning
                ? 'border-white/80 brightness-125 shadow-[0_0_16px_rgba(255,255,255,0.55)]'
                : 'border-white/30 shadow-lg'
            }`}
          >
            {/* Extended invisible hit target for easy mouse grabbing & wheel scrolling */}
            <span aria-hidden="true" className="absolute -inset-x-3 -inset-y-2" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-r-md opacity-45 overflow-hidden"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(to bottom, rgba(0,0,0,0.55) 0px, rgba(0,0,0,0.55) 1.5px, transparent 1.5px, transparent 6px)',
                backgroundPositionY: `${grooveOffset}px`,
              }}
            />
          </button>
        </div>

        {/* Bottom watch strap stub */}
        <div
          className="bg-zinc-900 border-x border-b border-white/10 rounded-b-3xl transition-all duration-300"
          style={{
            width: preset.round ? 148 : Math.round(preset.width * 0.56),
            height: 44,
          }}
        />
      </div>
    </div>
  );
};
