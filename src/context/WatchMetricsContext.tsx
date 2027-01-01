import React, { createContext, useContext, useMemo } from 'react';

export type WatchTier = 'micro' | 'compact' | 'standard' | 'large';

export interface WatchMetrics {
  width: number;
  height: number;
  tier: WatchTier;
  round: boolean;
  /** Approximate diagonal class label for desktop preview */
  sizeHint: string;
  compact: boolean;
  showDockLabels: boolean;
  showArtist: boolean;
  showHeaderBrand: boolean;
  playBtn: number;
  skipBtn: number;
  modeBtn: number;
  dockHeight: number;
  dockIcon: number;
  titlePx: number;
  artistPx: number;
  bodyPx: number;
  padX: number;
  rowMinH: number;
  /** Circular-display safe-zone helpers (fall back cleanly when round=false) */
  roundHeaderPadX: number;
  roundDockPadX: number;
  roundSeekPadX: number;
  roundContentPadX: number;
  roundModalMaxW: number;
  roundQrSize: number;
}

function computeMetrics(width: number, height: number, round: boolean): WatchMetrics {
  const w = Math.max(180, Math.round(width || 320));
  const h = Math.max(180, Math.round(height || 384));
  const minSide = Math.min(w, h);
  const diag = Math.hypot(w, h);

  let tier: WatchTier = 'standard';
  let sizeHint = '2.2" – 2.7"';

  if (w <= 265 || h <= 295 || diag <= 385) {
    tier = 'micro';
    sizeHint = '1.8" – 2.0"';
  } else if (w <= 305 || h <= 345 || diag <= 455) {
    tier = 'compact';
    sizeHint = '2.0" – 2.3"';
  } else if (w >= 380 && h >= 430) {
    tier = 'large';
    sizeHint = '2.8" – 3.5"';
  }

  const compact = tier === 'micro' || (tier === 'compact' && h < 310);

  // Smooth proportional sizing across 1.8" (240px) -> 3.5" (480px+)
  const t = Math.max(0, Math.min(1, (diag - 340) / (720 - 340)));
  const lerp = (min: number, max: number) => Math.round(min + (max - min) * t);

  const playBtn = round
    ? Math.min(54, Math.max(38, Math.round(minSide * 0.135)))
    : Math.min(64, Math.max(40, lerp(44, 62)));
  const skipBtn = round
    ? Math.min(42, Math.max(30, Math.round(minSide * 0.105)))
    : Math.min(52, Math.max(34, lerp(36, 50)));
  const modeBtn = round
    ? Math.min(34, Math.max(26, Math.round(minSide * 0.088)))
    : Math.min(44, Math.max(30, lerp(30, 40)));
  const dockHeight = round
    ? Math.min(50, Math.max(40, Math.round(minSide * 0.128)))
    : Math.min(60, Math.max(40, lerp(42, 56)));
  const dockIcon = round
    ? Math.min(19, Math.max(15, Math.round(minSide * 0.05)))
    : Math.min(22, Math.max(15, lerp(16, 21)));
  const titlePx = round
    ? Math.min(16, Math.max(12, Math.round(minSide * 0.042)))
    : Math.min(19, Math.max(12, lerp(12.5, 18)));
  const artistPx = round
    ? Math.min(12, Math.max(9.5, Math.round(minSide * 0.031)))
    : Math.min(13.5, Math.max(10, lerp(10, 13)));
  const bodyPx = round
    ? Math.min(13, Math.max(10.5, Math.round(minSide * 0.034)))
    : Math.min(14, Math.max(11, lerp(11, 13.5)));
  const rowMinH = round
    ? Math.min(50, Math.max(40, Math.round(minSide * 0.125)))
    : Math.min(58, Math.max(40, lerp(42, 54)));

  const basePad = tier === 'micro' ? 8 : tier === 'compact' ? 10 : tier === 'large' ? 18 : 13;
  // Circular chord geometry for radius R = minSide / 2
  const R = minSide / 2;
  const chordPadAt = (yRatio: number) => {
    const dy = Math.abs(yRatio * minSide - R);
    const halfChord = Math.sqrt(Math.max(0, R * R - dy * dy));
    return Math.max(basePad, Math.round(R - halfChord + 10));
  };

  const roundHeaderPadX = round ? Math.max(48, Math.min(Math.round(w * 0.24), chordPadAt(0.11))) : basePad;
  const roundDockPadX = round ? Math.max(52, Math.min(Math.round(w * 0.24), chordPadAt(0.87))) : tier === 'micro' ? 4 : 8;
  const roundSeekPadX = round ? Math.max(36, Math.round(w * 0.135)) : 0;
  const roundContentPadX = round ? Math.max(32, Math.round(w * 0.115)) : basePad;
  const padX = round ? roundContentPadX : basePad;
  const roundModalMaxW = round ? Math.max(200, Math.round(minSide * 0.78)) : 330;
  const roundQrSize = round
    ? Math.max(88, Math.min(156, Math.round(minSide * 0.41)))
    : tier === 'micro'
      ? 104
      : tier === 'compact'
        ? 122
        : tier === 'large'
          ? 168
          : 142;

  return {
    width: w,
    height: h,
    tier,
    round,
    sizeHint,
    compact,
    showDockLabels: round ? minSide >= 300 : h >= 295 && w >= 230,
    showArtist: h >= 265,
    showHeaderBrand: w >= 210,
    playBtn,
    skipBtn,
    modeBtn,
    dockHeight,
    dockIcon,
    titlePx,
    artistPx,
    bodyPx,
    padX,
    rowMinH,
    roundHeaderPadX,
    roundDockPadX,
    roundSeekPadX,
    roundContentPadX,
    roundModalMaxW,
    roundQrSize,
  };
}

const WatchMetricsContext = createContext<WatchMetrics>(
  computeMetrics(320, 384, false),
);

interface WatchMetricsProviderProps {
  width: number;
  height: number;
  round: boolean;
  children: React.ReactNode;
}

export const WatchMetricsProvider: React.FC<WatchMetricsProviderProps> = ({
  width,
  height,
  round,
  children,
}) => {
  const value = useMemo(
    () => computeMetrics(width, height, round),
    [width, height, round],
  );
  return (
    <WatchMetricsContext.Provider value={value}>
      {children}
    </WatchMetricsContext.Provider>
  );
};

export function useWatchMetrics(): WatchMetrics {
  return useContext(WatchMetricsContext);
}
