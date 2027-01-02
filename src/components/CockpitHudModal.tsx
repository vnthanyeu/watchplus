import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  FlipVertical2,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun,
  X,
} from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { AccentColor, Song } from '../types/music';
import { ACCENT_THEMES } from '../utils/musicUtils';

interface CockpitHudModalProps {
  currentSong: Song | null;
  isPlaying: boolean;
  progressRatio: number;
  accentColor: AccentColor;
  wakeLockEnabled: boolean;
  wakeLockSupported: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleWakeLock: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const COMPASS_LABELS = ['B', 'ĐB', 'Đ', 'ĐN', 'N', 'TN', 'T', 'TB'];

function headingToCompass(deg: number | null): string {
  if (deg === null || !Number.isFinite(deg)) return '--';
  const norm = ((deg % 360) + 360) % 360;
  return COMPASS_LABELS[Math.round(norm / 45) % 8];
}

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function bearingDeg(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return ((toDeg(Math.atan2(y, x)) % 360) + 360) % 360;
}

function formatTripClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const CockpitHudModal: React.FC<CockpitHudModalProps> = ({
  currentSong,
  isPlaying,
  progressRatio,
  accentColor,
  wakeLockEnabled,
  wakeLockSupported,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleWakeLock,
  onClose,
  onToast,
}) => {
  const m = useWatchMetrics();
  const accent = ACCENT_THEMES[accentColor];
  const isCompact = m.round || m.tier === 'micro';

  const [demoMode, setDemoMode] = useState(false);
  const [mirrorMode, setMirrorMode] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [headingDeg, setHeadingDeg] = useState<number | null>(null);
  const [tripMeters, setTripMeters] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [gpsStatus, setGpsStatus] = useState<'searching' | 'ready' | 'weak' | 'denied' | 'blocked' | 'insecure' | 'unsupported'>(
    () => (typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'searching' : 'unsupported'),
  );
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | null>(null);
  const [gpsMode, setGpsMode] = useState<'high' | 'low'>('high');
  const [gpsRetryKey, setGpsRetryKey] = useState(0);

  const lastCoordRef = useRef<{ lat: number; lon: number; ts: number } | null>(null);
  const lastMoveTsRef = useRef(0);
  const demoPhaseRef = useRef(0);

  // Elapsed trip timer + smooth stop decay when real GPS hasn't reported motion for >= 4.5s
  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      if (!demoMode && lastMoveTsRef.current > 0 && Date.now() - lastMoveTsRef.current >= 4500) {
        lastMoveTsRef.current = 0;
        setSpeedKmh(0);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [demoMode]);

  // Real GPS tracking when NOT in Demo simulation mode (high-accuracy first, automatic Wi-Fi/cell fallback)
  useEffect(() => {
    if (demoMode) return;
    if (typeof window !== 'undefined' && window.isSecureContext === false && !window.WatchAndroid) {
      setGpsStatus('insecure');
      return;
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('unsupported');
      return;
    }

    let cancelled = false;
    let watchId: number | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    setGpsStatus('searching');
    setGpsAccuracyM(null);
    lastCoordRef.current = null;
    lastMoveTsRef.current = 0;

    const handleSuccess = (pos: GeolocationPosition) => {
      if (cancelled) return;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      setGpsStatus('ready');
      const { latitude, longitude, speed, heading, accuracy } = pos.coords;
      if (typeof accuracy === 'number' && Number.isFinite(accuracy)) {
        setGpsAccuracyM(Math.max(1, Math.round(accuracy)));
      }
      const now = pos.timestamp || Date.now();
      const accOk = typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy <= 80;

      const hasValidSpeed =
        typeof speed === 'number' && Number.isFinite(speed) && speed > 0.3;
      let gotNewSpeed = hasValidSpeed;
      let nextKmh = hasValidSpeed ? speed * 3.6 : 0;
      let computedHeading: number | null =
        typeof heading === 'number' && Number.isFinite(heading) && heading >= 0
          ? heading
          : null;

      if (!lastCoordRef.current) {
        if (accOk) {
          lastCoordRef.current = { lat: latitude, lon: longitude, ts: now };
        }
      } else {
        const dist = haversineMeters(
          lastCoordRef.current.lat,
          lastCoordRef.current.lon,
          latitude,
          longitude,
        );
        const dtSec = Math.max(0.5, (now - lastCoordRef.current.ts) / 1000);
        // Ignore noisy indoor Wi-Fi jumps (> 80m accuracy) for trip distance accumulation
        if (accOk) {
          if (dist > 400) {
            // Reset anchor after large teleport/glitch
            lastCoordRef.current = { lat: latitude, lon: longitude, ts: now };
          } else if (dist >= 1.8) {
            setTripMeters((prev) => prev + dist);
            if (!hasValidSpeed) {
              nextKmh = (dist / dtSec) * 3.6;
              gotNewSpeed = true;
            }
            if (computedHeading === null) {
              computedHeading = bearingDeg(
                lastCoordRef.current.lat,
                lastCoordRef.current.lon,
                latitude,
                longitude,
              );
            }
            // Only advance anchor once movement passes jitter floor so slow steps accumulate!
            lastCoordRef.current = { lat: latitude, lon: longitude, ts: now };
          }
        }
      }

      if (gotNewSpeed) {
        const clamped = nextKmh < 1.2 ? 0 : Math.min(299, Math.round(nextKmh));
        setSpeedKmh(clamped);
        setMaxSpeedKmh((prev) => Math.max(prev, clamped));
        if (clamped > 0) {
          lastMoveTsRef.current = Date.now();
        }
        if (computedHeading !== null && (clamped >= 1 || hasValidSpeed)) {
          setHeadingDeg(Math.round(((computedHeading % 360) + 360) % 360));
        }
      } else if (computedHeading !== null) {
        setHeadingDeg(Math.round(((computedHeading % 360) + 360) % 360));
      }
    };

    const startWatch = (highAccuracy: boolean) => {
      if (cancelled) return;
      if (!highAccuracy && fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      setGpsMode(highAccuracy ? 'high' : 'low');

      watchId = navigator.geolocation.watchPosition(
        handleSuccess,
        (err) => {
          if (cancelled) return;
          const msg = (err.message || '').toLowerCase();
          if (err.code === err.PERMISSION_DENIED) {
            if (msg.includes('permissions policy') || msg.includes('disabled in this document')) {
              setGpsStatus('blocked');
            } else {
              setGpsStatus('denied');
            }
            return;
          }
          // Fallback to Wi-Fi/Cell positioning if high-accuracy GPS times out or is unavailable indoors
          if (highAccuracy) {
            startWatch(false);
          } else {
            setGpsStatus('weak');
          }
        },
        {
          enableHighAccuracy: highAccuracy,
          maximumAge: highAccuracy ? 4000 : 15000,
          timeout: highAccuracy ? 10000 : 15000,
        },
      );
    };

    startWatch(true);

    // Quick fallback if high-accuracy satellite fix takes too long (common indoors / on desktop)
    fallbackTimer = setTimeout(() => {
      if (!cancelled) {
        startWatch(false);
      }
    }, 8500);

    return () => {
      cancelled = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [demoMode, gpsRetryKey]);

  const handleRetryGps = () => {
    if (demoMode) return;
    setGpsRetryKey((prev) => prev + 1);
    onToast('Đang dò lại tín hiệu GPS…');
  };

  // Realistic simulated cruising speed & heading for instant desk/indoor testing
  useEffect(() => {
    if (!demoMode) return;
    const id = setInterval(() => {
      demoPhaseRef.current += 0.22;
      const p = demoPhaseRef.current;
      // Smooth wave ranging ~22 to ~88 km/h with realistic acceleration feel
      const rawSpeed = 54 + Math.sin(p) * 26 + Math.sin(p * 0.43) * 10;
      const next = Math.max(0, Math.min(180, Math.round(rawSpeed)));
      const nextHeading = Math.round(((p * 28) % 360 + 360) % 360);
      setSpeedKmh(next);
      setMaxSpeedKmh((prev) => Math.max(prev, next));
      setHeadingDeg(nextHeading);
      // Add distance traveled over 0.25s tick
      setTripMeters((prev) => prev + (next / 3.6) * 0.25);
    }, 250);
    return () => clearInterval(id);
  }, [demoMode]);

  const handleResetTrip = () => {
    setTripMeters(0);
    setElapsedSec(0);
    setMaxSpeedKmh(demoMode ? speedKmh : 0);
    lastCoordRef.current = null;
    try {
      navigator.vibrate?.(15);
    } catch {
      // ignore
    }
    onToast('Đã đặt lại hành trình');
  };

  const handleToggleDemo = () => {
    setDemoMode((prev) => {
      const next = !prev;
      if (!next) {
        setSpeedKmh(0);
        setHeadingDeg(null);
      }
      onToast(
        next ? 'Đang chạy thử HUD mô phỏng' : 'Đã chuyển về tốc độ GPS thực',
      );
      return next;
    });
  };

  const handleToggleMirror = () => {
    setMirrorMode((prev) => {
      const next = !prev;
      onToast(
        next
          ? 'Đã lật gương chiếu lên kính lái'
          : 'Đã quay về chế độ xem trực tiếp',
      );
      return next;
    });
  };

  const hapticTap = (cb: () => void) => {
    try {
      navigator.vibrate?.(12);
    } catch {
      // ignore
    }
    cb();
  };

  // Dynamic futuristic color shift based on current speed tier
  const speedColor =
    speedKmh >= 80
      ? '#ff2e88'
      : speedKmh >= 45
        ? '#00f5d4'
        : '#38bdf8';
  const speedGlow =
    speedKmh >= 80
      ? 'rgba(255,46,136,0.65)'
      : speedKmh >= 45
        ? 'rgba(0,245,212,0.58)'
        : 'rgba(56,189,248,0.52)';

  const arcRadius = isCompact ? 54 : m.tier === 'large' ? 88 : 72;
  const arcStroke = isCompact ? 5 : 6.5;
  const svgSize = (arcRadius + arcStroke + 6) * 2;
  const center = svgSize / 2;
  const maxGaugeKmh = 120;
  const gaugeFrac = Math.max(0, Math.min(1, speedKmh / maxGaugeKmh));
  // 240° sweep from 150° (bottom-left) clockwise to 390° (bottom-right)
  const sweepDeg = 240;
  const fullArcLen = (2 * Math.PI * arcRadius * sweepDeg) / 360;
  const ringCircumference = 2 * Math.PI * arcRadius;

  const tripValueText =
    tripMeters < 1000
      ? String(Math.round(tripMeters))
      : (tripMeters / 1000).toFixed(tripMeters >= 10000 ? 1 : 2);
  const tripUnitText = tripMeters < 1000 ? 'm' : 'km';
  const compassLabel = headingToCompass(headingDeg);
  const padX = m.round ? Math.max(24, Math.round(m.roundContentPadX * 0.72)) : 12;

  return (
    <div
      data-no-swipe="true"
      className="absolute inset-0 z-50 bg-black flex flex-col justify-between overflow-hidden select-none"
      style={{
        paddingTop: m.round ? 14 : 10,
        paddingBottom: m.round ? 14 : 10,
        paddingLeft: padX,
        paddingRight: padX,
      }}
    >
      {/* Ambient OLED radial energy halo reacting to speed */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-500"
        style={{
          background: mirrorMode
            ? '#000000'
            : `radial-gradient(circle at 50% 42%, ${speedColor}26 0%, rgba(0,0,0,0.92) 68%)`,
        }}
      />

      {/* Top HUD Toolbar (stays normal orientation so it's easy to exit even in mirror mode) */}
      <div className="relative z-10 flex items-center justify-between gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleToggleDemo}
          className={`h-7 px-2.5 rounded-full font-semibold flex items-center gap-1 cursor-pointer active:scale-95 transition-all border whitespace-nowrap ${
            demoMode
              ? 'bg-cyan-400/90 border-cyan-100/70 text-black glass-gloss shadow-[0_0_12px_rgba(0,245,212,0.45)]'
              : 'glass-chip text-white/85'
          }`}
          style={{ fontSize: isCompact ? 9 : 10 }}
        >
          <Gauge className="w-3 h-3 shrink-0" />
          <span>{demoMode ? 'Mô phỏng' : 'Thử chạy'}</span>
        </button>

        <div className="flex items-center gap-1">
          {wakeLockSupported && (
            <button
              type="button"
              onClick={() => hapticTap(onToggleWakeLock)}
              aria-label="Giữ sáng màn hình"
              title="Giữ sáng màn hình"
              className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer active:scale-95 border ${
                wakeLockEnabled
                  ? 'bg-amber-400/25 border-amber-300/60 text-amber-200'
                  : 'glass-chip text-white/70'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleMirror}
            aria-label="Lật gương chiếu kính lái"
            title="Lật gương chiếu kính lái"
            className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer active:scale-95 border ${
              mirrorMode
                ? 'bg-white text-black border-white shadow-[0_0_12px_rgba(255,255,255,0.55)]'
                : 'glass-chip text-white/85'
            }`}
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng buồng lái HUD"
            className="w-7 h-7 rounded-full glass-chip text-white flex items-center justify-center cursor-pointer active:scale-95"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center Cockpit Projection Zone (flips vertically when Windshield Mirror mode is ON) */}
      <div
        className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center transition-transform duration-300"
        style={{
          transform: mirrorMode ? 'scaleY(-1)' : 'none',
        }}
      >
        {/* Speedometer Arc + Digital Readout */}
        <div
          className="relative flex items-center justify-center shrink-0"
          style={{ width: svgSize, height: svgSize * 0.82 }}
        >
          <svg
            width={svgSize}
            height={svgSize}
            viewBox={`0 0 ${svgSize} ${svgSize}`}
            className="overflow-visible"
            style={{ transform: 'rotate(150deg)' }}
          >
            {/* Background track arc */}
            <circle
              cx={center}
              cy={center}
              r={arcRadius}
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth={arcStroke}
              strokeLinecap="round"
              strokeDasharray={`${fullArcLen} ${ringCircumference}`}
            />
            {/* Active neon speed arc */}
            <circle
              cx={center}
              cy={center}
              r={arcRadius}
              fill="none"
              stroke={speedColor}
              strokeWidth={arcStroke}
              strokeLinecap="round"
              strokeDasharray={`${fullArcLen * gaugeFrac} ${ringCircumference}`}
              style={{
                filter: `drop-shadow(0 0 10px ${speedGlow})`,
                transition: 'stroke-dasharray 220ms ease-out, stroke 350ms ease',
              }}
            />
          </svg>

          {/* Giant Center Speed Number */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
            <span
              className="font-mono-num font-bold leading-none tracking-tight transition-colors duration-300"
              style={{
                fontSize: isCompact ? 42 : m.tier === 'large' ? 68 : 54,
                color: speedColor,
                textShadow: `0 0 22px ${speedGlow}`,
              }}
            >
              {speedKmh}
            </span>
            <span
              className="font-semibold tracking-[0.22em] text-white/70 mt-1"
              style={{ fontSize: isCompact ? 8.5 : 10.5 }}
            >
              KM/H
            </span>
            <button
              type="button"
              onClick={handleRetryGps}
              disabled={demoMode}
              title={demoMode ? 'Đang chạy mô phỏng' : 'Chạm để dò lại GPS'}
              className={`flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full transition ${
                demoMode
                  ? 'text-white/60 cursor-default'
                  : 'text-white/75 hover:text-white hover:bg-white/10 cursor-pointer active:scale-95'
              }`}
              style={{ fontSize: isCompact ? 8.5 : 9.5 }}
            >
              <Compass
                className="w-3 h-3 shrink-0 transition-transform duration-300"
                style={{
                  color:
                    !demoMode && (gpsStatus === 'denied' || gpsStatus === 'blocked' || gpsStatus === 'insecure' || gpsStatus === 'unsupported')
                      ? '#fb7185'
                      : !demoMode && gpsStatus === 'weak'
                        ? '#fbbf24'
                        : speedColor,
                  transform: headingDeg !== null ? `rotate(${headingDeg}deg)` : undefined,
                }}
              />
              <span className="font-mono-num font-semibold text-white/90 whitespace-nowrap">
                {headingDeg !== null
                  ? `${compassLabel} ${headingDeg}°`
                  : demoMode
                    ? 'B 0°'
                    : gpsStatus === 'ready'
                      ? gpsAccuracyM !== null
                        ? `GPS ±${gpsAccuracyM}m`
                        : 'GPS sẵn sàng'
                      : gpsStatus === 'denied'
                        ? 'Chưa cấp GPS'
                        : gpsStatus === 'blocked'
                          ? 'Mở tab riêng'
                          : gpsStatus === 'insecure'
                            ? 'Cần HTTPS / APK'
                            : gpsStatus === 'weak'
                              ? 'GPS yếu · Thử lại'
                              : gpsStatus === 'unsupported'
                                ? 'Không GPS'
                                : gpsMode === 'low'
                                  ? 'Dò Wi-Fi…'
                                  : 'Dò GPS…'}
              </span>
            </button>
          </div>
        </div>

        {/* Trip Stats Row (Distance · Time · Max Speed + Reset) */}
        <div
          className="w-full max-w-[300px] grid grid-cols-3 gap-1.5 mt-1"
          style={{ paddingLeft: m.round ? 14 : 0, paddingRight: m.round ? 14 : 0 }}
        >
          <div className="rounded-2xl glass-surface px-1.5 py-1.5 text-center">
            <p className="text-[8.5px] text-white/55 font-medium leading-none">Quãng đường</p>
            <p
              className="font-mono-num font-bold text-white leading-tight mt-0.5"
              style={{ fontSize: isCompact ? 11 : 13 }}
            >
              {tripValueText}{' '}
              <span className="text-[8.5px] text-white/55 font-normal">{tripUnitText}</span>
            </p>
          </div>
          <div className="rounded-2xl glass-surface px-1.5 py-1.5 text-center">
            <p className="text-[8.5px] text-white/55 font-medium leading-none">Thời gian</p>
            <p
              className="font-mono-num font-bold text-white leading-tight mt-0.5"
              style={{ fontSize: isCompact ? 11 : 13 }}
            >
              {formatTripClock(elapsedSec)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetTrip}
            title="Chạm để đặt lại hành trình"
            className="rounded-2xl glass-surface px-1.5 py-1.5 text-center cursor-pointer active:scale-95 hover:border-white/35 transition"
          >
            <p className="text-[8.5px] text-white/55 font-medium leading-none inline-flex items-center gap-0.5">
              <span>Đỉnh</span>
              <RotateCcw className="w-2.5 h-2.5 opacity-70" />
            </p>
            <p
              className="font-mono-num font-bold text-white leading-tight mt-0.5"
              style={{ fontSize: isCompact ? 11 : 13 }}
            >
              {maxSpeedKmh}
            </p>
          </button>
        </div>
      </div>

      {/* Bottom Giant Blind-Touch Music Bar (glove- & ride-friendly) */}
      <div
        className="relative z-10 w-full max-w-[320px] mx-auto rounded-full glass-capsule px-2.5 py-2 flex flex-col gap-1.5 shrink-0"
        style={{
          marginBottom: m.round ? 2 : 0,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 0 20px ${accent.softBg}`,
        }}
      >
        <div className="px-2 flex items-center justify-between gap-2 min-w-0">
          <span
            className="font-bold text-white truncate"
            style={{ fontSize: isCompact ? 10 : 11.5 }}
          >
            {currentSong?.title || '1chai65 Watch'}
          </span>
          <span className="text-[9px] text-white/55 shrink-0 font-mono-num">
            {Math.round(Math.max(0, Math.min(1, progressRatio)) * 100)}%
          </span>
        </div>

        {/* Hairline glowing progress bar */}
        <div className="mx-2 h-[3px] rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-200"
            style={{
              width: `${Math.max(0, Math.min(100, progressRatio * 100))}%`,
              background: accent.progressGradient,
            }}
          />
        </div>

        {/* Giant blind-touch buttons */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => hapticTap(onPrev)}
            aria-label="Bài trước"
            className="rounded-full bg-white/12 border border-white/25 text-white flex items-center justify-center cursor-pointer active:scale-90 transition"
            style={{ width: isCompact ? 38 : 46, height: isCompact ? 34 : 40 }}
          >
            <SkipBack className="fill-current" style={{ width: isCompact ? 16 : 19, height: isCompact ? 16 : 19 }} />
          </button>

          <button
            type="button"
            onClick={() => hapticTap(onTogglePlay)}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
            className="rounded-full glass-gloss border border-white/45 flex items-center justify-center cursor-pointer active:scale-90 transition"
            style={{
              width: isCompact ? 48 : 58,
              height: isCompact ? 36 : 44,
              backgroundColor: accent.hex,
              color: accent.contrastText,
              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.55), 0 0 20px ${accent.glow}`,
            }}
          >
            {isPlaying ? (
              <Pause className="fill-current" style={{ width: isCompact ? 18 : 22, height: isCompact ? 18 : 22 }} />
            ) : (
              <Play className="fill-current ml-0.5" style={{ width: isCompact ? 18 : 22, height: isCompact ? 18 : 22 }} />
            )}
          </button>

          <button
            type="button"
            onClick={() => hapticTap(onNext)}
            aria-label="Bài tiếp"
            className="rounded-full bg-white/12 border border-white/25 text-white flex items-center justify-center cursor-pointer active:scale-90 transition"
            style={{ width: isCompact ? 38 : 46, height: isCompact ? 34 : 40 }}
          >
            <SkipForward className="fill-current" style={{ width: isCompact ? 16 : 19, height: isCompact ? 16 : 19 }} />
          </button>
        </div>
      </div>
    </div>
  );
};
