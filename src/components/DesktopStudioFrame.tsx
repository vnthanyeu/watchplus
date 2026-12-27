import React from 'react';
import {
  Download,
  Maximize2,
  Minimize2,
  Watch,
} from 'lucide-react';
import { WatchPreset, WatchShape, WaveTheme } from '../types/music';
import {
  SOCIAL_LINKS,
  WATCH_PRESETS,
  WAVE_THEMES,
} from '../utils/musicUtils';

interface DesktopStudioFrameProps {
  preset: WatchPreset;
  waveTheme: WaveTheme;
  isFullscreenPreview: boolean;
  onSelectPreset: (shape: WatchShape) => void;
  onChangeWaveTheme: (theme: WaveTheme) => void;
  onToggleFullscreen: () => void;
  onCrownPress: () => void;
  children: React.ReactNode;
}

export const DesktopStudioFrame: React.FC<DesktopStudioFrameProps> = ({
  preset,
  waveTheme,
  isFullscreenPreview,
  onSelectPreset,
  onChangeWaveTheme,
  onToggleFullscreen,
  onCrownPress,
  children,
}) => {
  if (isFullscreenPreview) {
    return (
      <div className="relative w-screen h-[100dvh] bg-black">
        {children}
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label="Thoát toàn màn hình"
          title="Về khung đồng hồ"
          className="fixed top-2 right-2 z-50 w-9 h-9 rounded-full bg-zinc-900/90 border border-white/15 text-zinc-200 flex items-center justify-center hover:bg-zinc-800 cursor-pointer"
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="w-screen h-[100dvh] bg-[#060608] text-white overflow-y-auto flex items-center justify-center p-6 lg:p-10">
      <div className="w-full max-w-[960px] flex flex-col lg:flex-row items-center justify-center gap-10 lg:gap-16">
        {/* Live Interactive 2.5" Smartwatch Hardware Frame */}
        <div className="relative flex flex-col items-center shrink-0">
          {/* Top watch strap stub */}
          <div
            className="bg-zinc-900 border-x border-t border-white/10 rounded-t-3xl"
            style={{
              width: preset.round ? 148 : Math.round(preset.width * 0.56),
              height: 44,
            }}
          />

          <div className="relative flex items-center">
            {/* Bezel chassis */}
            <div
              className="relative bg-[#151519] border border-white/20 p-[12px] shadow-[0_30px_80px_rgba(0,0,0,0.85)]"
              style={{
                borderRadius: preset.round ? preset.radius + 14 : preset.radius + 12,
              }}
            >
              {/* Actual Watch Screen Viewport */}
              <div
                className="relative overflow-hidden bg-black border border-white/10"
                style={{
                  width: preset.width,
                  height: preset.height,
                  borderRadius: preset.radius,
                }}
              >
                {children}
              </div>
            </div>

            {/* Interactive Digital Crown (returns to Now Playing screen) */}
            <button
              type="button"
              onClick={onCrownPress}
              title="Nút vặn đồng hồ · Bấm để về màn hình Phát"
              aria-label="Về màn hình Phát"
              className="w-3 h-14 -ml-[1px] rounded-r-md bg-gradient-to-b from-zinc-500 via-zinc-300 to-zinc-600 border-y border-r border-white/30 hover:brightness-110 active:scale-y-95 transition cursor-pointer shadow-lg"
            />
          </div>

          {/* Bottom watch strap stub */}
          <div
            className="bg-zinc-900 border-x border-b border-white/10 rounded-b-3xl"
            style={{
              width: preset.round ? 148 : Math.round(preset.width * 0.56),
              height: 44,
            }}
          />
        </div>

        {/* Minimal Companion Control Panel (desktop only) */}
        <aside className="w-full max-w-[340px] space-y-6">
          <div>
            <div className="flex items-center gap-2 text-zinc-400 text-[12px] mb-1.5">
              <Watch className="w-4 h-4 text-[#ff2e88]" />
              <span>Tự co giãn cho đồng hồ 1.8" – 3.5"</span>
            </div>
            <h1 className="text-[28px] font-bold tracking-tight leading-tight">
              1chai65 Watch
            </h1>
            <p className="text-[13.5px] text-zinc-400 mt-1.5 leading-relaxed">
              Giao diện tự căn chỉnh theo kích thước màn hình từ 1.8 inch đến 3.5 inch. Nhấn lại tab đang mở để quay về màn Phát nhạc.
            </p>
          </div>

          {/* Screen Size / Shape Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-zinc-300">Kích thước mặt</span>
              <span className="font-mono-num text-zinc-500">{preset.spec}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {WATCH_PRESETS.map((p) => {
                const active = p.id === preset.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPreset(p.id)}
                    className={`h-11 px-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-900 border-[#ff2e88] text-white'
                        : 'bg-zinc-950 border-white/10 text-zinc-400 hover:text-white hover:border-white/25'
                    }`}
                  >
                    <div className="text-[12px] font-semibold leading-tight">
                      {p.label}
                    </div>
                    <div className="text-[10px] font-mono-num text-zinc-500 mt-0.5">
                      {p.spec}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Wave Color Quick Selector */}
          <div className="space-y-2.5">
            <span className="text-[12px] font-semibold text-zinc-300 block">
              Màu sóng nhạc
            </span>
            <div className="flex items-center gap-2.5">
              {WAVE_THEMES.map((t) => {
                const active = t.id === waveTheme;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChangeWaveTheme(t.id)}
                    aria-label={t.label}
                    title={t.label}
                    className={`w-9 h-9 rounded-full border-2 transition-transform cursor-pointer ${
                      active
                        ? 'border-white scale-110'
                        : 'border-white/20 hover:scale-105'
                    }`}
                    style={{ background: t.color }}
                  />
                );
              })}
            </div>
          </div>

          {/* Primary Preview Action + Download HTML + Links */}
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="w-full h-11 rounded-xl bg-white text-black text-[13px] font-semibold flex items-center justify-center gap-2 hover:bg-zinc-200 active:scale-[0.98] transition cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Xem toàn màn hình</span>
            </button>

            {typeof window !== 'undefined' && window.location.protocol !== 'file:' && (
              <a
                href="/1chai65-watch.html"
                download="1chai65-watch.html"
                className="w-full h-10 rounded-xl bg-zinc-900 border border-white/15 text-white text-[12.5px] font-semibold flex items-center justify-center gap-2 hover:bg-zinc-800 active:scale-[0.98] transition"
              >
                <Download className="w-4 h-4 text-[#ff2e88]" />
                <span>Tải file HTML</span>
              </a>
            )}

            <div className="flex items-center justify-center gap-5 text-[12px] text-zinc-400">
              <a
                href={SOCIAL_LINKS.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                Facebook
              </a>
              <a
                href={SOCIAL_LINKS.tiktok}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                TikTok
              </a>
              <a
                href={SOCIAL_LINKS.zalo}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                Zalo
              </a>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
