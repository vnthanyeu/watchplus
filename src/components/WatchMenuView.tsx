import React from 'react';
import {
  FolderPlus,
  Repeat,
  Repeat1,
  Shuffle,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { RepeatMode, WaveTheme } from '../types/music';
import { SOCIAL_LINKS, WAVE_THEMES } from '../utils/musicUtils';
import { PWAInstallButton } from './PWAInstallButton';

interface WatchMenuViewProps {
  waveTheme: WaveTheme;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  offlineMode: boolean;
  savedCount: number;
  wakeLockEnabled: boolean;
  wakeLockSupported: boolean;
  onChangeTheme: (theme: WaveTheme) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSwitchOnline: () => void;
  onSwitchOffline: () => void;
  onPickOfflineFiles: () => void;
  onToggleWakeLock: () => void;
}

export const WatchMenuView: React.FC<WatchMenuViewProps> = ({
  waveTheme,
  isShuffle,
  repeatMode,
  offlineMode,
  savedCount,
  wakeLockEnabled,
  wakeLockSupported,
  onChangeTheme,
  onToggleShuffle,
  onCycleRepeat,
  onSwitchOnline,
  onSwitchOffline,
  onPickOfflineFiles,
  onToggleWakeLock,
}) => {
  const m = useWatchMetrics();
  const btnH = m.tier === 'micro' ? 38 : m.tier === 'large' ? 48 : 44;

  return (
    <div
      className="h-full w-full watch-scroll space-y-2.5 pb-3"
      style={{ paddingLeft: m.padX, paddingRight: m.padX }}
    >
      {/* Wave Color Selector */}
      <section>
        <p
          className="font-semibold text-zinc-400 mb-1.5"
          style={{ fontSize: m.tier === 'micro' ? 10 : 11 }}
        >
          Màu sóng nhạc
        </p>
        <div className="grid grid-cols-4 gap-1.5">
          {WAVE_THEMES.map((theme) => {
            const active = waveTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onChangeTheme(theme.id)}
                aria-label={theme.label}
                title={theme.label}
                className={`rounded-2xl flex items-center justify-center border transition-transform active:scale-95 cursor-pointer ${
                  active
                    ? 'bg-zinc-800 border-white'
                    : 'bg-zinc-950 border-white/10'
                }`}
                style={{ height: btnH }}
              >
                <span
                  className={m.tier === 'micro' ? 'w-4 h-4 rounded-full' : 'w-5 h-5 rounded-full'}
                  style={{ background: theme.color }}
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* Playback Mode Controls */}
      <section className="space-y-1.5">
        <p
          className="font-semibold text-zinc-400"
          style={{ fontSize: m.tier === 'micro' ? 10 : 11 }}
        >
          Chế độ phát
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleShuffle}
            className={`rounded-2xl px-2 flex items-center justify-center gap-1.5 font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
              isShuffle
                ? 'bg-[#ff2e88]/20 border-[#ff2e88] text-[#ff85b8]'
                : 'bg-zinc-950 border-white/10 text-zinc-300'
            }`}
            style={{ minHeight: btnH, fontSize: m.tier === 'micro' ? 10.5 : 11.5 }}
          >
            <Shuffle className="w-3.5 h-3.5 shrink-0" />
            <span>Ngẫu nhiên</span>
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            className={`rounded-2xl px-2 flex items-center justify-center gap-1.5 font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
              repeatMode > 0
                ? 'bg-[#ff2e88]/20 border-[#ff2e88] text-[#ff85b8]'
                : 'bg-zinc-950 border-white/10 text-zinc-300'
            }`}
            style={{ minHeight: btnH, fontSize: m.tier === 'micro' ? 10.5 : 11.5 }}
          >
            {repeatMode === 2 ? (
              <Repeat1 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Repeat className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {repeatMode === 0
                ? 'Lặp: Tắt'
                : repeatMode === 1
                  ? 'Lặp hết'
                  : 'Lặp 1'}
            </span>
          </button>
        </div>
      </section>

      {/* Audio Source */}
      <section className="space-y-1.5">
        <p
          className="font-semibold text-zinc-400"
          style={{ fontSize: m.tier === 'micro' ? 10 : 11 }}
        >
          Nguồn nhạc
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onSwitchOnline}
            className={`rounded-2xl px-2 flex items-center justify-center gap-1.5 font-semibold border cursor-pointer whitespace-nowrap ${
              !offlineMode
                ? 'bg-[#ff2e88] border-[#ff2e88] text-white'
                : 'bg-zinc-950 border-white/10 text-zinc-300'
            }`}
            style={{ minHeight: btnH, fontSize: m.tier === 'micro' ? 10.5 : 11.5 }}
          >
            <Wifi className="w-3.5 h-3.5 shrink-0" />
            <span>Online</span>
          </button>

          <button
            type="button"
            onClick={() => (savedCount > 0 ? onSwitchOffline() : onPickOfflineFiles())}
            className={`rounded-2xl px-2 flex items-center justify-center gap-1.5 font-semibold border cursor-pointer whitespace-nowrap ${
              offlineMode
                ? 'bg-cyan-500 border-cyan-400 text-black'
                : 'bg-zinc-950 border-white/10 text-zinc-300'
            }`}
            style={{ minHeight: btnH, fontSize: m.tier === 'micro' ? 10.5 : 11.5 }}
          >
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>{savedCount ? `Offline (${savedCount})` : 'Offline'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onPickOfflineFiles}
          className="w-full rounded-2xl px-3 bg-zinc-900 border border-white/10 text-cyan-300 font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          style={{ minHeight: btnH, fontSize: m.tier === 'micro' ? 11 : 12 }}
        >
          <FolderPlus className="w-4 h-4 shrink-0" />
          <span>Thêm nhạc từ máy</span>
        </button>
      </section>

      {/* Watch Screen Wake Lock */}
      {wakeLockSupported && (
        <section>
          <button
            type="button"
            onClick={onToggleWakeLock}
            className={`w-full rounded-2xl px-3 border flex items-center justify-between font-semibold cursor-pointer ${
              wakeLockEnabled
                ? 'bg-amber-500/15 border-amber-400/60 text-amber-300'
                : 'bg-zinc-950 border-white/10 text-zinc-300'
            }`}
            style={{ minHeight: btnH, fontSize: m.tier === 'micro' ? 11 : 12 }}
          >
            <span className="flex items-center gap-2 truncate">
              <Sun className="w-4 h-4 shrink-0" />
              <span className="truncate">Giữ sáng màn hình</span>
            </span>
            <span className="text-[10.5px] font-mono-num shrink-0 ml-1">
              {wakeLockEnabled ? 'BẬT' : 'TẮT'}
            </span>
          </button>
        </section>
      )}

      {/* Install PWA to Watch */}
      <section>
        <PWAInstallButton
          compact={m.tier === 'micro'}
          height={btnH}
          fontSize={m.tier === 'micro' ? 11 : 12}
        />
      </section>

      {/* Social Links */}
      <section className="pt-1 border-t border-white/10">
        <div className="grid grid-cols-3 gap-1.5">
          <a
            href={SOCIAL_LINKS.facebook}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-zinc-950 border border-white/10 text-zinc-200 font-semibold flex items-center justify-center"
            style={{ height: btnH - 4, fontSize: m.tier === 'micro' ? 10 : 11 }}
          >
            Facebook
          </a>
          <a
            href={SOCIAL_LINKS.tiktok}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-zinc-950 border border-white/10 text-zinc-200 font-semibold flex items-center justify-center"
            style={{ height: btnH - 4, fontSize: m.tier === 'micro' ? 10 : 11 }}
          >
            TikTok
          </a>
          <a
            href={SOCIAL_LINKS.zalo}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-zinc-950 border border-white/10 text-zinc-200 font-semibold flex items-center justify-center"
            style={{ height: btnH - 4, fontSize: m.tier === 'micro' ? 10 : 11 }}
          >
            Zalo
          </a>
        </div>
      </section>
    </div>
  );
};
