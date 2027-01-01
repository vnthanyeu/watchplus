import React from 'react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { AccentColor, BgEffect } from '../types/music';
import { ACCENT_THEMES } from '../utils/musicUtils';

interface WatchBgEffectsProps {
  effect: BgEffect;
  accentColor: AccentColor;
}

const RAIN_DROPS = [
  { left: '8%', delay: '0s', dur: '1.5s', h: 0.7 },
  { left: '19%', delay: '0.6s', dur: '1.35s', h: 0.9 },
  { left: '31%', delay: '0.2s', dur: '1.65s', h: 0.65 },
  { left: '43%', delay: '1.1s', dur: '1.4s', h: 0.85 },
  { left: '54%', delay: '0.45s', dur: '1.55s', h: 0.75 },
  { left: '66%', delay: '0.9s', dur: '1.3s', h: 0.95 },
  { left: '78%', delay: '0.1s', dur: '1.6s', h: 0.7 },
  { left: '88%', delay: '0.75s', dur: '1.45s', h: 0.8 },
  { left: '14%', delay: '1.25s', dur: '1.5s', h: 0.6 },
  { left: '73%', delay: '1.35s', dur: '1.7s', h: 0.65 },
];

const FIREFLIES = [
  { left: '12%', top: '16%', dur: '4.6s', delay: '0s', c: '#fde047' },
  { left: '82%', top: '18%', dur: '5.2s', delay: '0.8s', c: '#00f5d4' },
  { left: '16%', top: '44%', dur: '4.2s', delay: '1.4s', c: '#fde047' },
  { left: '84%', top: '48%', dur: '5.5s', delay: '0.4s', c: '#ff85b8' },
  { left: '24%', top: '62%', dur: '4.9s', delay: '2.1s', c: '#00f5d4' },
  { left: '76%', top: '30%', dur: '4.4s', delay: '1.1s', c: '#fde047' },
  { left: '10%', top: '30%', dur: '5.8s', delay: '2.6s', c: '#fef08a' },
  { left: '88%', top: '60%', dur: '4.7s', delay: '1.7s', c: '#fde047' },
];

const BUTTERFLIES = [
  {
    cls: 'fx-bf-1',
    left: '10%',
    top: '20%',
    color: '#00f5d4',
    glow: 'rgba(0, 245, 212, 0.75)',
    scale: 1,
    flapDelay: '0s',
  },
  {
    cls: 'fx-bf-2',
    left: '74%',
    top: '18%',
    color: '#ff2e88',
    glow: 'rgba(255, 46, 136, 0.78)',
    scale: 0.92,
    flapDelay: '0.14s',
  },
  {
    cls: 'fx-bf-3',
    left: '14%',
    top: '46%',
    color: '#ff4da6',
    glow: 'rgba(255, 77, 166, 0.7)',
    scale: 0.84,
    flapDelay: '0.22s',
  },
  {
    cls: 'fx-bf-4',
    left: '76%',
    top: '44%',
    color: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.72)',
    scale: 0.88,
    flapDelay: '0.08s',
  },
  {
    cls: 'fx-bf-5',
    left: '26%',
    top: '8%',
    color: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.68)',
    scale: 0.76,
    flapDelay: '0.3s',
  },
  {
    cls: 'fx-bf-6',
    left: '66%',
    top: '6%',
    color: '#ff2e88',
    glow: 'rgba(255, 46, 136, 0.7)',
    scale: 0.74,
    flapDelay: '0.18s',
  },
];

const DUST_SPECKS = [
  { left: '20%', top: '14%', dur: '2.8s', delay: '0s', color: '#00f5d4' },
  { left: '70%', top: '12%', dur: '3.2s', delay: '0.7s', color: '#ff85b8' },
  { left: '8%', top: '38%', dur: '2.5s', delay: '1.2s', color: '#ff85b8' },
  { left: '88%', top: '34%', dur: '3.4s', delay: '0.4s', color: '#00f5d4' },
  { left: '82%', top: '54%', dur: '2.9s', delay: '1.6s', color: '#67e8f9' },
];

export const WatchBgEffects: React.FC<WatchBgEffectsProps> = ({
  effect,
  accentColor,
}) => {
  const m = useWatchMetrics();

  if (effect === 'off') return null;

  const baseScale =
    m.tier === 'micro' ? 0.72 : m.tier === 'compact' ? 0.86 : m.tier === 'large' ? 1.18 : 1;

  if (effect === 'rain') {
    const streakH = Math.round(28 * baseScale);
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {RAIN_DROPS.map((d, i) => (
          <span
            key={i}
            className="fx-anim fx-rain absolute -top-10 w-[1.5px] rounded-full"
            style={{
              left: d.left,
              height: Math.round(streakH * d.h),
              background:
                'linear-gradient(180deg, rgba(125,211,252,0) 0%, rgba(125,211,252,0.55) 100%)',
              animationDuration: d.dur,
              animationDelay: d.delay,
            }}
          />
        ))}
      </div>
    );
  }

  if (effect === 'fireflies') {
    const dotSize = Math.max(3, Math.round(4.5 * baseScale));
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {FIREFLIES.map((f, i) => (
          <span
            key={i}
            className="fx-anim fx-firefly absolute rounded-full"
            style={{
              left: f.left,
              top: f.top,
              width: dotSize,
              height: dotSize,
              backgroundColor: f.c,
              boxShadow: `0 0 ${Math.round(9 * baseScale)}px ${f.c}`,
              animationDuration: f.dur,
              animationDelay: f.delay,
            }}
          />
        ))}
      </div>
    );
  }

  if (effect === 'aurora') {
    const accent = ACCENT_THEMES[accentColor];
    const secondary = accentColor === 'cyan' ? '#a855f7' : '#00f5d4';
    const orbW = Math.round(m.width * 0.92);
    const orbH = Math.round(m.height * 0.56);
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        <div
          className="fx-anim fx-aurora absolute rounded-full"
          style={{
            width: orbW,
            height: orbH,
            left: '-18%',
            top: '-10%',
            background: `radial-gradient(ellipse at center, ${accent.hex}55 0%, ${accent.hex}18 48%, transparent 74%)`,
            filter: 'blur(26px)',
          }}
        />
        <div
          className="fx-anim fx-aurora absolute rounded-full"
          style={{
            width: Math.round(orbW * 0.85),
            height: Math.round(orbH * 0.9),
            right: '-22%',
            top: '18%',
            background: `radial-gradient(ellipse at center, ${secondary}4a 0%, ${secondary}14 50%, transparent 74%)`,
            filter: 'blur(28px)',
            animationDelay: '-5.5s',
          }}
        />
      </div>
    );
  }

  // effect === 'butterflies': 4 lightweight glowing SVG butterflies + 5 tiny dust specks
  const bfBase = Math.round(24 * baseScale);
  const dustSize = Math.max(2, Math.round(3 * baseScale));

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {DUST_SPECKS.map((s, i) => (
        <span
          key={i}
          className="fx-anim fx-dust absolute rounded-full"
          style={{
            left: s.left,
            top: s.top,
            width: dustSize,
            height: dustSize,
            backgroundColor: s.color,
            boxShadow: `0 0 ${Math.round(6 * baseScale)}px ${s.color}`,
            animationDuration: s.dur,
            animationDelay: s.delay,
          }}
        />
      ))}

      {BUTTERFLIES.map((bf, i) => {
        const w = Math.round(bfBase * bf.scale);
        const h = Math.round(bfBase * bf.scale * 0.82);
        return (
          <div
            key={i}
            className={`fx-anim ${bf.cls} absolute will-change-transform`}
            style={{
              left: bf.left,
              top: bf.top,
              width: w,
              height: h,
              filter: `drop-shadow(0 0 ${Math.round(5 * baseScale)}px ${bf.glow})`,
            }}
          >
            <svg
              viewBox="0 0 32 26"
              width={w}
              height={h}
              fill="none"
              className="overflow-visible"
            >
              {/* Left Wings */}
              <g
                className="fx-anim fx-wing-l"
                style={{ animationDelay: bf.flapDelay }}
              >
                <path
                  d="M15.4 12.6C12.2 5.4 5.2 2.2 2.8 5.2C0.6 8 4.4 13.4 12.8 14.2"
                  fill={bf.color}
                  fillOpacity="0.82"
                />
                <path
                  d="M15.2 14.4C10.8 14.8 5.4 17.6 5.8 20.6C6.2 23.2 11.4 22.4 14.8 17.6"
                  fill={bf.color}
                  fillOpacity="0.58"
                />
              </g>
              {/* Right Wings */}
              <g
                className="fx-anim fx-wing-r"
                style={{ animationDelay: bf.flapDelay }}
              >
                <path
                  d="M16.6 12.6C19.8 5.4 26.8 2.2 29.2 5.2C31.4 8 27.6 13.4 19.2 14.2"
                  fill={bf.color}
                  fillOpacity="0.82"
                />
                <path
                  d="M16.8 14.4C21.2 14.8 26.6 17.6 26.2 20.6C25.8 23.2 20.6 22.4 17.2 17.6"
                  fill={bf.color}
                  fillOpacity="0.58"
                />
              </g>
              {/* Tiny glowing body */}
              <ellipse cx="16" cy="14" rx="1.1" ry="4.4" fill="#ffffff" fillOpacity="0.92" />
            </svg>
          </div>
        );
      })}
    </div>
  );
};
