import React from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { RotaryScrollIndicator } from '../hooks/useRotaryCrown';
import { AccentColor } from '../types/music';
import { ACCENT_THEMES } from '../utils/musicUtils';

interface RotaryHudProps {
  accentColor: AccentColor;
  volumeVisible: boolean;
  volumeValue: number;
  scrollHud: RotaryScrollIndicator;
}

/** Build an SVG arc path centered at (cx, cy) from startDeg to endDeg (0° = 3 o'clock). */
function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const startRad = (startDeg * Math.PI) / 180;
  const endRad = (endDeg * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  const sweep = endDeg >= startDeg ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export const RotaryHud: React.FC<RotaryHudProps> = ({
  accentColor,
  volumeVisible,
  volumeValue,
  scrollHud,
}) => {
  const m = useWatchMetrics();
  const accent = ACCENT_THEMES[accentColor];
  const clampedVol = Math.max(0, Math.min(100, Math.round(volumeValue)));

  const VolIcon =
    clampedVol === 0 ? VolumeX : clampedVol < 50 ? Volume1 : Volume2;

  const side = Math.min(m.width, m.height);
  const cx = m.width / 2;
  const cy = m.height / 2;
  const arcR = Math.max(24, side / 2 - 7);

  // Curved arc span on the right bezel: -52° (top-right) to +52° (bottom-right)
  const volStart = 52; // bottom-right = 0%
  const volEnd = -52; // top-right = 100%
  const volActiveEnd = volStart + (volEnd - volStart) * (clampedVol / 100);

  // Scroll indicator arc on the right bezel: -44° (top) to +44° (bottom)
  const scrStart = -44;
  const scrEnd = 44;
  const scrSpan = scrEnd - scrStart;
  const thumbDeg = scrSpan * scrollHud.thumbFrac;
  const thumbStart = scrStart + (scrSpan - thumbDeg) * scrollHud.ratio;
  const thumbEnd = thumbStart + thumbDeg;

  return (
    <>
      {/* Curved / Vertical Bezel Scroll Arc (shows smoothly while rotating on lists/lyrics/menu) */}
      {scrollHud.visible && !volumeVisible && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-40 transition-opacity duration-200"
        >
          {m.round ? (
            <svg width={m.width} height={m.height} className="w-full h-full">
              <path
                d={describeArc(cx, cy, arcR, scrStart, scrEnd)}
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              <path
                d={describeArc(cx, cy, arcR, thumbStart, thumbEnd)}
                fill="none"
                stroke={accent.hex}
                strokeWidth={3.5}
                strokeLinecap="round"
                style={{ filter: `drop-shadow(0 0 6px ${accent.glow})` }}
              />
            </svg>
          ) : (
            <div className="absolute right-1 top-1/2 -translate-y-1/2 h-[46%] w-[4px] rounded-full bg-white/15 overflow-hidden">
              <div
                className="absolute left-0 right-0 rounded-full transition-[top] duration-75"
                style={{
                  height: `${Math.round(scrollHud.thumbFrac * 100)}%`,
                  top: `${Math.round((1 - scrollHud.thumbFrac) * scrollHud.ratio * 100)}%`,
                  backgroundColor: accent.hex,
                  boxShadow: `0 0 8px ${accent.glow}`,
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Liquid Glass Volume Arc HUD (shows while rotating crown / bezel on Player tab) */}
      {volumeVisible && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-50 transition-opacity duration-200"
        >
          {m.round ? (
            <>
              <svg width={m.width} height={m.height} className="w-full h-full">
                <path
                  d={describeArc(cx, cy, arcR, volEnd, volStart)}
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth={5}
                  strokeLinecap="round"
                />
                {clampedVol > 0 && (
                  <path
                    d={describeArc(cx, cy, arcR, volActiveEnd, volStart)}
                    fill="none"
                    stroke={accent.hex}
                    strokeWidth={5}
                    strokeLinecap="round"
                    style={{ filter: `drop-shadow(0 0 8px ${accent.glow})` }}
                  />
                )}
              </svg>
              <div
                className="absolute left-1/2 -translate-x-1/2 glass-modal rounded-full px-3 py-1 flex items-center gap-1.5 border border-white/30"
                style={{
                  top: Math.max(30, Math.round(m.height * 0.14)),
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.4), 0 0 18px ${accent.softBg}, 0 8px 20px rgba(0,0,0,0.6)`,
                }}
              >
                <VolIcon className="w-3.5 h-3.5" style={{ color: accent.hex }} />
                <span className="font-mono-num font-bold text-white text-[12px] leading-none">
                  {clampedVol}%
                </span>
              </div>
            </>
          ) : (
            <div
              className="absolute right-1.5 top-1/2 -translate-y-1/2 glass-modal rounded-full px-1.5 py-2 flex flex-col items-center gap-1.5 border border-white/30"
              style={{
                boxShadow: `inset 0 1px 0 rgba(255,255,255,0.4), 0 0 16px ${accent.softBg}, 0 10px 22px rgba(0,0,0,0.6)`,
              }}
            >
              <span className="font-mono-num font-bold text-white text-[9.5px] leading-none">
                {clampedVol}
              </span>
              <div
                className="w-[6px] rounded-full bg-white/18 relative overflow-hidden"
                style={{ height: Math.max(54, Math.min(96, Math.round(m.height * 0.28))) }}
              >
                <div
                  className="absolute bottom-0 left-0 right-0 rounded-full transition-[height] duration-75"
                  style={{
                    height: `${clampedVol}%`,
                    backgroundColor: accent.hex,
                    boxShadow: `0 0 8px ${accent.glow}`,
                  }}
                />
              </div>
              <VolIcon className="w-3 h-3" style={{ color: accent.hex }} />
            </div>
          )}
        </div>
      )}
    </>
  );
};
