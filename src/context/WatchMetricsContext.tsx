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
}

function computeMetrics(width: number, height: number, round: boolean): WatchMetrics {
  const w = Math.max(180, Math.round(width || 320));
  const h = Math.max(180, Math.round(height || 384));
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

  const playBtn = Math.min(64, Math.max(40, lerp(44, 62)));
  const skipBtn = Math.min(52, Math.max(34, lerp(36, 50)));
  const modeBtn = Math.min(44, Math.max(30, lerp(30, 40)));
  const dockHeight = Math.min(60, Math.max(40, lerp(42, 56)));
  const dockIcon = Math.min(22, Math.max(15, lerp(16, 21)));
  const titlePx = Math.min(19, Math.max(12, lerp(12.5, 18)));
  const artistPx = Math.min(13.5, Math.max(10, lerp(10, 13)));
  const bodyPx = Math.min(14, Math.max(11, lerp(11, 13.5)));
  const rowMinH = Math.min(58, Math.max(40, lerp(42, 54)));

  const basePad = tier === 'micro' ? 8 : tier === 'compact' ? 10 : tier === 'large' ? 18 : 13;
  const padX = round ? Math.max(24, Math.round(w * 0.085)) : basePad;

  return {
    width: w,
    height: h,
    tier,
    round,
    sizeHint,
    compact,
    showDockLabels: h >= 295 && w >= 230,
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
