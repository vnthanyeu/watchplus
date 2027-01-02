import React, { useEffect, useRef, useState } from 'react';
import { AlignLeft } from 'lucide-react';
import { AccentColor, WaveTheme } from '../types/music';
import { ACCENT_THEMES } from '../utils/musicUtils';

interface VinylVisualizerProps {
  isPlaying: boolean;
  isSC: boolean;
  waveTheme: WaveTheme;
  accentColor: AccentColor;
  artworkUrl?: string;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  dataArrayRef: React.MutableRefObject<Uint8Array<ArrayBuffer> | null>;
  size: number;
  onDiscTap: () => void;
}

function getThemeColors(theme: WaveTheme, accentColor: AccentColor, hueShift: number) {
  if (theme === 'white') {
    return { stroke1: '#ffffff', stroke2: 'rgba(226, 232, 240, 0.5)', glow: '#ffffff' };
  }
  if (theme === 'rainbow') {
    const h1 = Math.floor(hueShift % 360);
    const h2 = Math.floor((hueShift + 120) % 360);
    return {
      stroke1: `hsl(${h1}, 95%, 62%)`,
      stroke2: `hsla(${h2}, 95%, 62%, 0.6)`,
      glow: `hsl(${h1}, 95%, 60%)`,
    };
  }
  const acc = ACCENT_THEMES[accentColor];
  return { stroke1: acc.hex, stroke2: acc.stroke2, glow: acc.hex };
}

function drawSmoothClosedWave(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  strokeStyle: string,
  lineWidth: number,
  glowColor: string,
) {
  const n = points.length;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    const midX = (p0.x + p1.x) / 2;
    const midY = (p0.y + p1.y) / 2;
    if (i === 0) {
      const prev = points[n - 1];
      ctx.moveTo((prev.x + p0.x) / 2, (prev.y + p0.y) / 2);
    }
    ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
  }
  ctx.closePath();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = strokeStyle;
  ctx.shadowBlur = 12;
  ctx.shadowColor = glowColor;
  ctx.stroke();
  ctx.restore();
}

export const VinylVisualizer: React.FC<VinylVisualizerProps> = ({
  isPlaying,
  isSC,
  waveTheme,
  accentColor,
  artworkUrl,
  analyserRef,
  dataArrayRef,
  size,
  onDiscTap,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const discRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(0);
  const [imgErrorUrl, setImgErrorUrl] = useState<string | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const isSCRef = useRef(isSC);
  const themeRef = useRef(waveTheme);
  const accentRef = useRef(accentColor);

  isPlayingRef.current = isPlaying;
  isSCRef.current = isSC;
  themeRef.current = waveTheme;
  accentRef.current = accentColor;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    const segments = 56;
    const cx = size / 2;
    const cy = size / 2;
    const baseRadius = size * 0.345;
    const maxAmp = size * 0.088;

    const render = () => {
      rafId = requestAnimationFrame(render);
      const playing = isPlayingRef.current;
      phaseRef.current += playing ? 0.055 : 0.015;
      const phase = phaseRef.current;

      ctx.clearRect(0, 0, size, size);

      let bassSum = 0;
      const freqValues = new Array<number>(segments).fill(0);
      const analyser = analyserRef.current;
      const dataArray = dataArrayRef.current;

      if (analyser && dataArray && playing && !isSCRef.current) {
        analyser.getByteFrequencyData(dataArray);
        for (let i = 0; i < 10; i++) bassSum += dataArray[i] || 0;
        for (let i = 0; i < segments; i++) {
          const mirrorIdx = i < segments / 2 ? i : segments - 1 - i;
          const idx = Math.floor((mirrorIdx / (segments / 2)) * (dataArray.length * 0.65));
          freqValues[i] = (dataArray[idx] || 0) / 255;
        }
      } else if (playing) {
        for (let i = 0; i < segments; i++) {
          freqValues[i] =
            Math.abs(Math.sin(phase * 1.4 + i * 0.28)) * 0.65 +
            Math.abs(Math.cos(phase * 2.1 - i * 0.17)) * 0.35;
        }
        bassSum = (Math.sin(phase * 2.5) * 0.5 + 0.5) * 1800;
      } else {
        for (let i = 0; i < segments; i++) {
          freqValues[i] = 0.08 + Math.sin(phase + i * 0.22) * 0.04;
        }
      }

      if (discRef.current) {
        const bassIntensity = Math.min(1, bassSum / 2200);
        const scale = playing ? 1 + bassIntensity * 0.055 : 1;
        discRef.current.style.transform = `scale(${scale.toFixed(3)})`;
      }

      const outerPoints: { x: number; y: number }[] = [];
      const innerPoints: { x: number; y: number }[] = [];

      for (let i = 0; i < segments; i++) {
        const angle = (i / segments) * Math.PI * 2 - Math.PI / 2;
        const amp = freqValues[i];
        const ripple1 = Math.sin(i * 0.35 + phase * 1.8) * (playing ? 3 : 1);
        const ripple2 = Math.cos(i * 0.25 - phase * 1.5) * (playing ? 2.5 : 1);

        const r1 = baseRadius + amp * maxAmp + ripple1;
        const r2 = baseRadius - 2 + amp * maxAmp * 0.65 + ripple2;

        outerPoints.push({
          x: cx + Math.cos(angle) * r1,
          y: cy + Math.sin(angle) * r1,
        });
        innerPoints.push({
          x: cx + Math.cos(angle) * r2,
          y: cy + Math.sin(angle) * r2,
        });
      }

      const colors = getThemeColors(themeRef.current, accentRef.current, phase * 28);
      drawSmoothClosedWave(ctx, innerPoints, colors.stroke2, 1.8, colors.glow);
      drawSmoothClosedWave(ctx, outerPoints, colors.stroke1, 2.4, colors.glow);
    };

    render();
    return () => cancelAnimationFrame(rafId);
  }, [analyserRef, dataArrayRef, size]);

  const showArt = Boolean(artworkUrl) && imgErrorUrl !== artworkUrl;
  const discSize = Math.round(size * 0.62);
  const labelSize = Math.round(discSize * (showArt ? 0.58 : 0.38));
  const accent = ACCENT_THEMES[accentColor];

  return (
    <button
      type="button"
      onClick={onDiscTap}
      aria-label="Chạm đĩa để xem lời bài hát đồng bộ"
      title="Chạm đĩa để xem lời bài hát"
      className="group relative flex items-center justify-center shrink-0 rounded-full focus:outline-none active:scale-[0.97] transition-transform cursor-pointer"
      style={{ width: size, height: size }}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 pointer-events-none"
        style={{ width: size, height: size }}
      />
      <div
        ref={discRef}
        className="relative z-10 rounded-full flex items-center justify-center transition-transform duration-75"
        style={{
          width: discSize,
          height: discSize,
          background:
            'repeating-radial-gradient(#0b0b0d 0px, #0b0b0d 2px, #1d202b 3px, #0b0b0d 4.5px)',
          border: `2px solid ${accent.hex}88`,
          boxShadow: `0 8px 24px rgba(0,0,0,0.9), 0 0 18px ${accent.glow}`,
        }}
      >
        <div
          className="relative rounded-full overflow-hidden flex items-center justify-center animate-vinyl-spin"
          style={{
            width: labelSize,
            height: labelSize,
            animationPlayState: isPlaying ? 'running' : 'paused',
            background:
              waveTheme === 'white'
                ? 'radial-gradient(circle, #f8fafc 0%, #94a3b8 65%, #0f172a 100%)'
                : accent.discCenter,
            border: showArt ? '2px solid rgba(255,255,255,0.45)' : '3px solid #090b10',
            boxShadow: showArt ? '0 0 14px rgba(0,0,0,0.75)' : undefined,
          }}
        >
          {showArt && (
            <img
              src={artworkUrl}
              alt="Ảnh bìa bài hát"
              referrerPolicy="no-referrer"
              onError={() => setImgErrorUrl(artworkUrl ?? null)}
              className="absolute inset-0 w-full h-full object-cover"
              draggable={false}
            />
          )}
          {/* Subtle glass highlight sheen over album art */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.28) 0%, transparent 45%, rgba(0,0,0,0.24) 100%)',
            }}
          />
          {/* Vinyl center spindle hole */}
          <div
            className="relative z-10 rounded-full bg-black border border-white/30 shadow-inner"
            style={{ width: showArt ? '18%' : '24%', height: showArt ? '18%' : '24%' }}
          />
        </div>

        {/* Subtle Liquid Glass "Lời" hint pill tucked on bottom rim */}
        {size >= 96 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-0.5 rounded-full glass-chip px-1.5 py-0.5 text-white/90 font-semibold leading-none shadow-md"
            style={{ fontSize: size < 130 ? 8.5 : 9.5 }}
          >
            <AlignLeft className="w-2.5 h-2.5 opacity-80" />
            <span>Lời</span>
          </span>
        )}
      </div>
    </button>
  );
};

