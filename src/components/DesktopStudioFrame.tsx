import React from 'react';
import { WatchPreset } from '../types/music';

interface DesktopStudioFrameProps {
  preset: WatchPreset;
  onCrownPress: () => void;
  children: React.ReactNode;
}

export const DesktopStudioFrame: React.FC<DesktopStudioFrameProps> = ({
  preset,
  onCrownPress,
  children,
}) => {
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
