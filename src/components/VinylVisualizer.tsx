import React, { useEffect, useRef } from 'react';
import { WaveTheme } from '../types/music';

interface VinylVisualizerProps {
  isPlaying: boolean;
  isSC: boolean;
  waveTheme: WaveTheme;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  dataArrayRef: React.MutableRefObject<Uint8Array<ArrayBuffer> | null>;
  size: number;
  onTogglePlay: () => void;
}

function getThemeColors(theme: WaveTheme, hueShift: number) {
  if (theme === 'cyan') {
    return { stroke1: '#00f5d4', stroke2: 'rgba(56, 189, 248, 0.55)', glow: '#00f5d4' };
  }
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
  return { stroke1: '#ff2e88', stroke2: 'rgba(192, 132, 252, 0.58)', glow: '#ff2e88' };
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
  analyserRef,
  dataArrayRef,
  size,
  onTogglePlay,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const discRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(0);

  const isPlayingRef = useRef(isPlaying);
  const isSCRef = useRef(isSC);
  const themeRef = useRef(waveTheme);

  isPlayingRef.current = isPlaying;
  isSCRef.current = isSC;
  themeRef.current = waveTheme;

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

      const colors = getThemeColors(themeRef.current, phase * 28);
      drawSmoothClosedWave(ctx, innerPoints, colors.stroke2, 1.8, colors.glow);
      drawSmoothClosedWave(ctx, outerPoints, colors.stroke1, 2.4, colors.glow);
    };

    render();
    return () => cancelAnimationFrame(rafId);
  }, [analyserRef, dataArrayRef, size]);

  const discSize = Math.round(size * 0.62);
  const labelSize = Math.round(discSize * 0.36);

  return (
    <button
      type="button"
      onClick={onTogglePlay}
      aria-label={isPlaying ? 'Tạm dừng nhạc' : 'Phát nhạc'}
      title={isPlaying ? 'Chạm đĩa để tạm dừng' : 'Chạm đĩa để phát'}
      className="relative flex items-center justify-center shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 active:scale-[0.97] transition-transform cursor-pointer"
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
          border: '2px solid rgba(255,255,255,0.14)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.9)',
        }}
      >
        <div
          className="rounded-full flex items-center justify-center animate-vinyl-spin"
          style={{
            width: labelSize,
            height: labelSize,
            animationPlayState: isPlaying ? 'running' : 'paused',
            background:
              waveTheme === 'cyan'
                ? 'radial-gradient(circle, #67e8f9 0%, #0891b2 65%, #0f172a 100%)'
                : waveTheme === 'white'
                  ? 'radial-gradient(circle, #f8fafc 0%, #94a3b8 65%, #0f172a 100%)'
                  : 'radial-gradient(circle, #38bdf8 0%, #0284c7 62%, #0f172a 100%)',
            border: '3px solid #090b10',
          }}
        >
          <div className="w-[24%] h-[24%] rounded-full bg-black border border-white/10" />
        </div>
      </div>
    </button>
  );
};
