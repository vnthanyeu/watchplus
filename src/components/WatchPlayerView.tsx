import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { AccentColor, BgEffect, RepeatMode, Song, WaveTheme } from '../types/music';
import { ACCENT_THEMES } from '../utils/musicUtils';
import { LyricsOverlay } from './LyricsOverlay';
import { VinylVisualizer } from './VinylVisualizer';
import { WatchBgEffects } from './WatchBgEffects';

interface WatchPlayerViewProps {
  currentSong: Song | null;
  isPlaying: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  waveTheme: WaveTheme;
  bgEffect: BgEffect;
  accentColor: AccentColor;
  progressRatio: number;
  currentTimeMs: number;
  currentTimeText: string;
  totalTimeText: string;
  scStatus: 'loading' | 'ready' | 'error';
  offlineMode: boolean;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  dataArrayRef: React.MutableRefObject<Uint8Array<ArrayBuffer> | null>;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (ratio: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
}

export const WatchPlayerView: React.FC<WatchPlayerViewProps> = ({
  currentSong,
  isPlaying,
  isShuffle,
  repeatMode,
  waveTheme,
  bgEffect,
  accentColor,
  progressRatio,
  currentTimeMs,
  currentTimeText,
  totalTimeText,
  scStatus,
  offlineMode,
  analyserRef,
  dataArrayRef,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
}) => {
  const m = useWatchMetrics();
  const titleWrapRef = useRef<HTMLDivElement | null>(null);
  const titleTextRef = useRef<HTMLSpanElement | null>(null);
  const vizSlotRef = useRef<HTMLDivElement | null>(null);
  const [shouldMarquee, setShouldMarquee] = useState(false);
  const [vizSize, setVizSize] = useState(124);
  const [showLyrics, setShowLyrics] = useState(false);

  const displayTitle = currentSong
    ? currentSong.title
    : offlineMode
      ? 'CHƯA CÓ NHẠC OFFLINE'
      : scStatus === 'error'
        ? 'LỖI KẾT NỐI SOUNDCLOUD'
        : 'ĐANG TẢI PLAYLIST...';

  const displayArtist = currentSong?.artist
    ? currentSong.artist
    : offlineMode
      ? 'Nhạc offline · 1chai65'
      : '1chai65 · SoundCloud';

  useEffect(() => {
    const check = () => {
      if (titleWrapRef.current && titleTextRef.current) {
        setShouldMarquee(
          titleTextRef.current.scrollWidth > titleWrapRef.current.clientWidth + 4,
        );
      }
    };
    const id = requestAnimationFrame(check);
    return () => cancelAnimationFrame(id);
  }, [displayTitle, m.width, m.titlePx]);

  useEffect(() => {
    const el = vizSlotRef.current;
    if (!el) return;
    const measure = () => {
      const side = Math.min(el.clientWidth, el.clientHeight);
      if (side > 0) {
        const clamped = Math.max(56, Math.min(Math.floor(side) - (m.round ? 14 : 4), 280));
        setVizSize(clamped);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [m.width, m.height, m.round]);

  const handleSeekPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    onSeek(ratio);
  };

  const accent = ACCENT_THEMES[accentColor];

  const progressGradient =
    waveTheme === 'white'
      ? 'linear-gradient(90deg,#e2e8f0,#ffffff)'
      : waveTheme === 'rainbow'
        ? 'linear-gradient(90deg,#ff2e88,#facc15,#00f5d4,#a855f7)'
        : accent.progressGradient;

  const iconPlaySize = Math.round(m.playBtn * 0.44);
  const iconSkipSize = Math.round(m.skipBtn * 0.44);
  const iconModeSize = Math.round(m.modeBtn * 0.44);
  const ctrlGap = m.round ? 4 : m.tier === 'micro' ? 4 : m.tier === 'large' ? 12 : 7;
  const ringRadius = Math.max(24, Math.floor(vizSize / 2) + 5);
  const ringBox = (ringRadius + 4) * 2;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedRatio = Math.max(0, Math.min(1, progressRatio));

  return (
    <div
      className="relative flex flex-col items-center justify-between h-full w-full select-none overflow-hidden"
      style={{
        paddingLeft: m.round ? m.roundContentPadX : m.padX,
        paddingRight: m.round ? m.roundContentPadX : m.padX,
        paddingTop: m.round ? 2 : m.tier === 'micro' ? 2 : 4,
        paddingBottom: m.round ? 2 : m.tier === 'micro' ? 3 : 6,
      }}
    >
      {/* Ultra-lightweight ambient background effect layer */}
      <WatchBgEffects effect={bgEffect} accentColor={accentColor} />

      {/* Spinning vinyl & circular wave visualizer (tap disc to play/pause) */}
      <div
        ref={vizSlotRef}
        className="relative z-10 flex items-center justify-center flex-1 min-h-0 w-full overflow-hidden"
      >
        {m.round && (
          <svg
            aria-hidden="true"
            width={ringBox}
            height={ringBox}
            viewBox={`0 0 ${ringBox} ${ringBox}`}
            className="pointer-events-none absolute -rotate-90"
          >
            <circle
              cx={ringBox / 2}
              cy={ringBox / 2}
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth={3}
            />
            <circle
              cx={ringBox / 2}
              cy={ringBox / 2}
              r={ringRadius}
              fill="none"
              stroke={waveTheme === 'white' ? '#ffffff' : accent.hex}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference * (1 - clampedRatio)}
              style={{
                filter:
                  waveTheme === 'white'
                    ? 'drop-shadow(0 0 4px rgba(255,255,255,0.4))'
                    : `drop-shadow(0 0 6px ${accent.glow})`,
                transition: 'stroke-dashoffset 180ms linear',
              }}
            />
          </svg>
        )}
        <VinylVisualizer
          isPlaying={isPlaying}
          isSC={Boolean(currentSong?.isSC)}
          waveTheme={waveTheme}
          accentColor={accentColor}
          artworkUrl={currentSong?.artworkUrl}
          analyserRef={analyserRef}
          dataArrayRef={dataArrayRef}
          size={vizSize}
          onDiscTap={() => setShowLyrics(true)}
        />
      </div>

      {/* Track Title + Artist */}
      <div
        className="relative z-10 w-full text-center shrink-0"
        style={{ paddingLeft: m.round ? 14 : 4, paddingRight: m.round ? 14 : 4 }}
      >
        <div
          ref={titleWrapRef}
          className="w-full overflow-hidden whitespace-nowrap"
        >
          <span
            ref={titleTextRef}
            className={`inline-block font-bold tracking-tight text-white leading-tight ${
              shouldMarquee ? 'marquee-run' : ''
            }`}
            style={{ fontSize: m.titlePx }}
          >
            {displayTitle}
          </span>
        </div>
        {m.showArtist && (
          <p
            className="text-zinc-400 truncate mt-0.5 leading-tight"
            style={{ fontSize: m.artistPx }}
          >
            {displayArtist}
          </p>
        )}
      </div>

      {/* Touch Seek Bar */}
      <div
        className="relative z-10 w-full shrink-0"
        style={{
          marginTop: m.round ? 2 : m.tier === 'micro' ? 2 : m.tier === 'large' ? 10 : 6,
          paddingLeft: m.round ? Math.max(8, m.roundSeekPadX - m.roundContentPadX) : 0,
          paddingRight: m.round ? Math.max(8, m.roundSeekPadX - m.roundContentPadX) : 0,
        }}
        data-no-swipe="true"
      >
        <div
          role="slider"
          aria-label="Thanh tiến trình bài hát"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressRatio * 100)}
          tabIndex={0}
          onPointerDown={handleSeekPointer}
          className="w-full flex items-center cursor-pointer touch-none"
          style={{ height: m.tier === 'micro' ? 16 : m.tier === 'large' ? 24 : 20 }}
        >
          <div
            className="w-full bg-white/15 backdrop-blur-sm border border-white/10 rounded-full relative overflow-visible"
            style={{ height: m.tier === 'micro' ? 4 : m.tier === 'large' ? 6 : 5 }}
          >
            <div
              className="h-full rounded-full relative"
              style={{
                width: `${Math.max(0, Math.min(100, progressRatio * 100))}%`,
                background: progressGradient,
                boxShadow:
                  waveTheme === 'white'
                    ? '0 0 8px rgba(255,255,255,0.4)'
                    : `0 0 10px ${accent.glow}`,
              }}
            >
              <span
                className="absolute right-0 translate-x-1/2 top-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.75)]"
                style={{
                  width: m.tier === 'micro' ? 9 : m.tier === 'large' ? 13 : 11,
                  height: m.tier === 'micro' ? 9 : m.tier === 'large' ? 13 : 11,
                }}
              />
            </div>
          </div>
        </div>
        <div
          className="flex justify-between font-mono-num text-white/60"
          style={{
            fontSize: m.tier === 'micro' ? 9 : m.tier === 'large' ? 11.5 : 10,
            marginTop: m.tier === 'micro' ? -2 : -1,
          }}
        >
          <span>{currentTimeText}</span>
          <span>{totalTimeText}</span>
        </div>
      </div>

      {/* Auto-scaled Transport Controls inside Liquid Glass Capsule */}
      <div
        className="relative z-10 flex items-center justify-center rounded-full glass-capsule shrink-0 max-w-full"
        style={{
          gap: ctrlGap,
          marginTop: m.round ? 2 : m.tier === 'micro' ? 2 : m.tier === 'large' ? 8 : 4,
          paddingLeft: m.round ? 6 : m.tier === 'micro' ? 6 : m.tier === 'large' ? 12 : 8,
          paddingRight: m.round ? 6 : m.tier === 'micro' ? 6 : m.tier === 'large' ? 12 : 8,
          paddingTop: m.round ? 3 : m.tier === 'micro' ? 3 : 5,
          paddingBottom: m.round ? 3 : m.tier === 'micro' ? 3 : 5,
        }}
      >
        <button
          type="button"
          onClick={onToggleShuffle}
          aria-label="Phát ngẫu nhiên"
          title="Phát ngẫu nhiên"
          className={`flex items-center justify-center rounded-full transition-all cursor-pointer shrink-0 active:scale-95 ${
            isShuffle ? 'border border-white/25' : 'text-white/60 hover:text-white active:bg-white/15'
          }`}
          style={{
            width: m.modeBtn,
            height: m.modeBtn,
            ...(isShuffle
              ? {
                  color: accent.hex,
                  backgroundColor: accent.softBg,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.3), 0 0 10px ${accent.softBg}`,
                }
              : {}),
          }}
        >
          <Shuffle style={{ width: iconModeSize, height: iconModeSize }} />
        </button>

        <button
          type="button"
          onClick={onPrev}
          aria-label="Bài trước"
          title="Bài trước"
          className="flex items-center justify-center rounded-full bg-white/12 border border-white/20 text-white active:scale-95 active:bg-white/25 transition cursor-pointer shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.32)]"
          style={{ width: m.skipBtn, height: m.skipBtn }}
        >
          <SkipBack
            className="fill-current"
            style={{ width: iconSkipSize, height: iconSkipSize }}
          />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
          title={isPlaying ? 'Tạm dừng' : 'Phát'}
          className="flex items-center justify-center rounded-full glass-gloss border border-white/40 active:scale-95 transition cursor-pointer shrink-0"
          style={{
            width: m.playBtn,
            height: m.playBtn,
            backgroundColor: waveTheme === 'white' ? '#ffffff' : accent.hex,
            color: waveTheme === 'white' ? '#000000' : accent.contrastText,
            boxShadow:
              waveTheme === 'white'
                ? 'inset 0 1px 0 rgba(255,255,255,0.8), 0 0 18px rgba(255,255,255,0.4)'
                : `inset 0 1px 0 rgba(255,255,255,0.55), 0 0 24px ${accent.glow}`,
          }}
        >
          {isPlaying ? (
            <Pause
              className="fill-current"
              style={{ width: iconPlaySize, height: iconPlaySize }}
            />
          ) : (
            <Play
              className="fill-current ml-0.5"
              style={{ width: iconPlaySize, height: iconPlaySize }}
            />
          )}
        </button>

        <button
          type="button"
          onClick={onNext}
          aria-label="Bài tiếp"
          title="Bài tiếp"
          className="flex items-center justify-center rounded-full bg-white/12 border border-white/20 text-white active:scale-95 active:bg-white/25 transition cursor-pointer shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.32)]"
          style={{ width: m.skipBtn, height: m.skipBtn }}
        >
          <SkipForward
            className="fill-current"
            style={{ width: iconSkipSize, height: iconSkipSize }}
          />
        </button>

        <button
          type="button"
          onClick={onCycleRepeat}
          aria-label="Lặp lại"
          title={
            repeatMode === 0
              ? 'Lặp: Tắt'
              : repeatMode === 1
                ? 'Lặp: Tất cả'
                : 'Lặp: 1 bài'
          }
          className={`flex items-center justify-center rounded-full transition-all cursor-pointer shrink-0 active:scale-95 ${
            repeatMode > 0 ? 'border border-white/25' : 'text-white/60 hover:text-white active:bg-white/15'
          }`}
          style={{
            width: m.modeBtn,
            height: m.modeBtn,
            ...(repeatMode > 0
              ? {
                  color: accent.hex,
                  backgroundColor: accent.softBg,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.3), 0 0 10px ${accent.softBg}`,
                }
              : {}),
          }}
        >
          {repeatMode === 2 ? (
            <Repeat1 style={{ width: iconModeSize, height: iconModeSize }} />
          ) : (
            <Repeat style={{ width: iconModeSize, height: iconModeSize }} />
          )}
        </button>
      </div>

      {/* Synchronized Lyrics Overlay (toggled by tapping spinning vinyl disc) */}
      {showLyrics && (
        <LyricsOverlay
          song={currentSong}
          currentTimeMs={currentTimeMs}
          accentColor={accentColor}
          onSeekRatio={onSeek}
          onClose={() => setShowLyrics(false)}
        />
      )}
    </div>
  );
};
