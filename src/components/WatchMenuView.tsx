import React, { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Circle,
  Copy,
  Download,
  ExternalLink,
  Gauge,
  Headphones,
  LogOut,
  Repeat,
  Repeat1,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Timer,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { QrPeerStatus } from '../hooks/useQrPeerSync';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import {
  AccentColor,
  BgEffect,
  DisplayShapeMode,
  EqPreset,
  PlaybackSpeed,
  RepeatMode,
  SleepTimerMinutes,
  Song,
  WaveTheme,
} from '../types/music';
import {
  ACCENT_LIST,
  ACCENT_THEMES,
  BG_EFFECT_OPTIONS,
  SOCIAL_LINKS,
  WAVE_THEMES,
} from '../utils/musicUtils';
import { CockpitHudModal } from './CockpitHudModal';
import { PWAInstallButton } from './PWAInstallButton';

interface WatchMenuViewProps {
  waveTheme: WaveTheme;
  bgEffect: BgEffect;
  accentColor: AccentColor;
  currentSong: Song | null;
  isPlaying: boolean;
  progressRatio: number;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  offlineMode: boolean;
  volume: number;
  eqPreset: EqPreset;
  playbackRate: PlaybackSpeed;
  sleepTimerMinutes: SleepTimerMinutes;
  sleepRemainingSec: number;
  wakeLockEnabled: boolean;
  wakeLockSupported: boolean;
  myRoomCode: string;
  activeRoomId: string | null;
  isRoomActive: boolean;
  isHost: boolean;
  isPeerConnected: boolean;
  qrPeerId: string;
  qrShareUrl: string;
  qrStatus: QrPeerStatus;
  qrErrorMsg: string;
  qrLastReceived: string;
  onChangeTheme: (theme: WaveTheme) => void;
  onChangeBgEffect: (effect: BgEffect) => void;
  onChangeAccent: (color: AccentColor) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleWakeLock: () => void;
  onChangeVolume: (volume: number) => void;
  onChangeEq: (preset: EqPreset) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onSetSleepTimer: (minutes: SleepTimerMinutes) => void;
  onOpenListenRoom: () => void;
  onCopyRoomCode: () => Promise<boolean>;
  onJoinRoom: (code: string) => boolean;
  onLeaveRoom: () => void;
  onOpenQrSync: () => void;
  onRegenerateQr: () => void;
  shapeMode: DisplayShapeMode;
  onChangeShapeMode: (mode: DisplayShapeMode) => void;
  onToast: (msg: string) => void;
}

const APK_DOWNLOAD_URL =
  'https://github.com/vnthanyeu/watchplus/releases/latest/download/1chai65-watch-universal.apk';
const BUGJAEGER_STORE_URL =
  'https://play.google.com/store/apps/details?id=eu.sisik.hackendebug';
const WEAR_INSTALLER_STORE_URL =
  'https://play.google.com/store/apps/details?id=org.freepoc.wearinstaller2';

const SLEEP_OPTIONS: { value: SleepTimerMinutes; label: string }[] = [
  { value: 0, label: 'Tắt' },
  { value: 15, label: '15p' },
  { value: 30, label: '30p' },
  { value: 60, label: '60p' },
];

function formatSleepCountdown(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const EQ_OPTIONS: { id: EqPreset; label: string }[] = [
  { id: 'flat', label: 'Mặc định' },
  { id: 'bass', label: 'Tăng Bass' },
  { id: 'vocal', label: 'Vocal' },
  { id: 'chill', label: 'Chill' },
];

const SPEED_OPTIONS: { value: PlaybackSpeed; label: string }[] = [
  { value: 0.75, label: '0.75x' },
  { value: 1, label: '1.0x' },
  { value: 1.25, label: '1.25x' },
];

export const WatchMenuView: React.FC<WatchMenuViewProps> = ({
  waveTheme,
  bgEffect,
  accentColor,
  isShuffle,
  repeatMode,
  offlineMode,
  volume,
  eqPreset,
  playbackRate,
  sleepTimerMinutes,
  sleepRemainingSec,
  wakeLockEnabled,
  wakeLockSupported,
  myRoomCode,
  activeRoomId,
  isRoomActive,
  isHost,
  isPeerConnected,
  onChangeTheme,
  onChangeBgEffect,
  onChangeAccent,
  onToggleShuffle,
  onCycleRepeat,
  onToggleWakeLock,
  onChangeVolume,
  onChangeEq,
  onChangeSpeed,
  onSetSleepTimer,
  onOpenListenRoom,
  onCopyRoomCode,
  onJoinRoom,
  onLeaveRoom,
  shapeMode,
  onChangeShapeMode,
  currentSong,
  isPlaying,
  progressRatio,
  onTogglePlay,
  onPrev,
  onNext,
  onToast,
}) => {
  const m = useWatchMetrics();
  const [activePopup, setActivePopup] = useState<'none' | 'tuner' | 'effects' | 'listen' | 'apk' | 'hud'>('none');
  const [apkTab, setApkTab] = useState<'qr' | 'guide'>('qr');
  const [roomInput, setRoomInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedApk, setCopiedApk] = useState(false);
  const lastNonZeroVolRef = useRef(volume > 0 ? volume : 80);

  const isMicro = m.tier === 'micro';
  const isLarge = m.tier === 'large';
  const isCompactUI = isMicro || m.round;
  const btnH = m.round ? 38 : isMicro ? 38 : isLarge ? 48 : 44;
  const popupPad = m.round ? 10 : isMicro ? 9 : isLarge ? 16 : 12;
  const popupGap = m.round ? 7 : isMicro ? 7 : isLarge ? 12 : 9;
  const popupMaxW = m.round ? m.roundModalMaxW : 330;
  const popupMaxH = m.round ? '78%' : '90%';
  const popupRadiusCls = m.round ? 'rounded-[28px]' : 'rounded-2xl';
  const optionH = m.round ? 32 : isMicro ? 32 : isLarge ? 40 : 36;
  const labelSize = isCompactUI ? 10 : isLarge ? 12 : 11;
  const optionFontSize = isCompactUI ? 10 : isLarge ? 11.5 : 10.5;
  const dotSize = m.round ? 28 : isMicro ? 28 : isLarge ? 38 : 34;
  const avatarSize = m.round ? 30 : isMicro ? 30 : isLarge ? 40 : 36;
  const qrSize = m.round
    ? m.roundQrSize
    : isMicro
      ? 104
      : m.tier === 'compact'
        ? 122
        : isLarge
          ? 168
          : 142;

  const displayRoomCode = activeRoomId ?? myRoomCode;
  const isSyncedOtherRoom =
    isRoomActive && activeRoomId !== null && activeRoomId !== myRoomCode;
  const showProminentLeave = isSyncedOtherRoom || isPeerConnected;

  const handleOpenListen = () => {
    onOpenListenRoom();
    setActivePopup('listen');
  };

  const handleOpenApk = () => {
    setApkTab('qr');
    setActivePopup('apk');
  };

  const handleCopyApkLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(APK_DOWNLOAD_URL);
      } else {
        const ta = document.createElement('textarea');
        ta.value = APK_DOWNLOAD_URL;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedApk(true);
      onToast('Đã sao chép link tải APK');
      setTimeout(() => setCopiedApk(false), 1800);
    } catch {
      onToast('Không sao chép được link APK');
    }
  };

  const handleCopy = async () => {
    const ok = await onCopyRoomCode();
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onJoinRoom(roomInput)) {
      setRoomInput('');
    }
  };

  const handleToggleMute = () => {
    if (volume > 0) {
      lastNonZeroVolRef.current = volume;
      onChangeVolume(0);
    } else {
      onChangeVolume(lastNonZeroVolRef.current || 80);
    }
  };

  const closePopup = () => setActivePopup('none');

  return (
    <>
      <div
        className={`h-full w-full watch-scroll space-y-2.5 ${
          m.round ? 'pt-1 pb-6' : 'pb-3'
        }`}
        style={{ paddingLeft: m.padX, paddingRight: m.padX }}
      >
        {/* Top 2x2 Quick Customize Pill Grid */}
        <section className="space-y-1.5">
          <p
            className={`font-semibold text-white/65 ${m.round ? 'text-center' : ''}`}
            style={{ fontSize: isCompactUI ? 10 : 11 }}
          >
            Tùy chỉnh nhanh
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {/* Row 1 Left: Chỉnh nhạc (Liquid Pink Glass) */}
            <button
              type="button"
              onClick={() => setActivePopup('tuner')}
              className="w-full rounded-full px-2 flex items-center justify-center gap-1.5 font-bold border border-pink-200/45 bg-[#ff2e88]/90 backdrop-blur-xl glass-gloss text-white cursor-pointer whitespace-nowrap truncate active:scale-[0.97] transition-transform shadow-[inset_0_1px_0_rgba(255,255,255,0.48),0_0_16px_rgba(255,46,136,0.46)]"
              style={{ height: btnH, fontSize: isMicro ? 10 : isLarge ? 12.5 : 11 }}
            >
              <SlidersHorizontal
                className="shrink-0"
                style={{ width: isMicro ? 12.5 : 14.5, height: isMicro ? 12.5 : 14.5 }}
              />
              <span className="truncate">Chỉnh nhạc</span>
            </button>

            {/* Row 1 Right: Hiệu ứng (Liquid Cyan Glass) */}
            <button
              type="button"
              onClick={() => setActivePopup('effects')}
              className="w-full rounded-full px-2 flex items-center justify-center gap-1.5 font-bold border border-cyan-100/65 bg-[#00f5d4]/90 backdrop-blur-xl glass-gloss text-black cursor-pointer whitespace-nowrap truncate active:scale-[0.97] transition-transform shadow-[inset_0_1px_0_rgba(255,255,255,0.72),0_0_16px_rgba(0,245,212,0.42)]"
              style={{ height: btnH, fontSize: isMicro ? 10 : isLarge ? 12.5 : 11 }}
            >
              <Sparkles
                className="shrink-0"
                style={{ width: isMicro ? 12.5 : 14.5, height: isMicro ? 12.5 : 14.5 }}
              />
              <span className="truncate">Hiệu ứng</span>
            </button>

            {/* Row 2 Left: Nghe chung (Liquid Purple-Pink Glass) */}
            <button
              type="button"
              onClick={handleOpenListen}
              className="relative w-full rounded-full px-2 border border-fuchsia-200/45 backdrop-blur-xl glass-gloss text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap truncate active:scale-[0.97] transition-transform"
              style={{
                height: btnH,
                fontSize: isMicro ? 10 : isLarge ? 12.5 : 11,
                background: 'linear-gradient(135deg, rgba(147,51,234,0.88) 0%, rgba(217,70,239,0.86) 48%, rgba(255,46,136,0.9) 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 0 16px rgba(217, 70, 239, 0.38)',
              }}
            >
              <Headphones
                className="shrink-0"
                style={{ width: isMicro ? 12.5 : 14.5, height: isMicro ? 12.5 : 14.5 }}
              />
              <span className="truncate">Nghe chung</span>
              {isRoomActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shadow-[0_0_6px_#34d399] animate-pulse shrink-0" />
              )}
            </button>

            {/* Row 2 Right: Tải APK (Liquid Blue-Cyan Glass) */}
            <button
              type="button"
              onClick={handleOpenApk}
              className="w-full rounded-full px-2 border border-sky-100/50 backdrop-blur-xl glass-gloss text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap truncate active:scale-[0.97] transition-transform"
              style={{
                height: btnH,
                fontSize: isMicro ? 10 : isLarge ? 12.5 : 11,
                background: 'linear-gradient(135deg, rgba(37,99,235,0.9) 0%, rgba(14,165,233,0.88) 52%, rgba(0,245,212,0.88) 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.48), 0 0 16px rgba(14, 165, 233, 0.42)',
              }}
            >
              <Download
                className="shrink-0"
                style={{ width: isMicro ? 12.5 : 14.5, height: isMicro ? 12.5 : 14.5 }}
              />
              <span className="truncate">Tải APK</span>
            </button>
          </div>

          {/* Row 3 Full-width: Buồng lái HUD (Tốc độ GPS + Lật gương kính lái + Điều khiển mù) */}
          <button
            type="button"
            onClick={() => setActivePopup('hud')}
            className="relative w-full rounded-full px-3 border border-cyan-100/55 backdrop-blur-xl glass-gloss text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap truncate active:scale-[0.97] transition-transform"
            style={{
              height: btnH,
              fontSize: isMicro ? 10 : isLarge ? 12.5 : 11,
              background:
                'linear-gradient(135deg, rgba(14,165,233,0.9) 0%, rgba(0,245,212,0.82) 52%, rgba(255,46,136,0.82) 100%)',
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,0.52), 0 0 18px rgba(0, 245, 212, 0.38)',
            }}
          >
            <Gauge
              className="shrink-0"
              style={{ width: isMicro ? 13 : 15, height: isMicro ? 13 : 15 }}
            />
            <span className="truncate">
              {isMicro ? 'Buồng lái HUD' : 'Buồng lái HUD · Tốc độ GPS'}
            </span>
          </button>
        </section>

        {/* Display Shape Mode (Tự động / Mặt vuông / Mặt tròn) */}
        <section className="space-y-1.5">
          <p
            className={`font-semibold text-zinc-400 ${m.round ? 'text-center' : ''}`}
            style={{ fontSize: isCompactUI ? 10 : 11 }}
          >
            Kiểu màn hình
          </p>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full glass-surface">
            {(
              [
                { id: 'auto', label: 'Tự động' },
                { id: 'rect', label: 'Vuông' },
                { id: 'round', label: 'Tròn' },
              ] as const
            ).map((opt) => {
              const active = shapeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeShapeMode(opt.id)}
                  className={`rounded-full px-1.5 font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all active:scale-95 whitespace-nowrap ${
                    active
                      ? 'text-white glass-gloss border border-white/35'
                      : 'text-white/65 hover:text-white border border-transparent'
                  }`}
                  style={{
                    height: isCompactUI ? 30 : 34,
                    fontSize: isCompactUI ? 10 : 11,
                    ...(active
                      ? {
                          backgroundColor: ACCENT_THEMES[accentColor].hex,
                          color: ACCENT_THEMES[accentColor].contrastText,
                          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.45), 0 0 12px ${ACCENT_THEMES[accentColor].glow}`,
                        }
                      : undefined),
                  }}
                >
                  {opt.id === 'rect' && <Square className="w-3 h-3 shrink-0" />}
                  {opt.id === 'round' && <Circle className="w-3 h-3 shrink-0" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Wave Color Selector */}
        <section>
          <p
            className={`font-semibold text-zinc-400 mb-1.5 ${m.round ? 'text-center' : ''}`}
            style={{ fontSize: isCompactUI ? 10 : 11 }}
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
                  className={`rounded-2xl flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                    active
                      ? 'glass-surface border-white/75'
                      : 'glass-chip'
                  }`}
                  style={{ height: btnH }}
                >
                  <span
                    className={isMicro ? 'w-4 h-4 rounded-full' : 'w-5 h-5 rounded-full'}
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
            style={{ fontSize: isMicro ? 10 : 11 }}
          >
            Chế độ phát
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onToggleShuffle}
              className={`rounded-2xl px-2 flex items-center justify-center gap-1.5 font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                isShuffle ? 'glass-surface text-white' : 'glass-chip text-zinc-200'
              }`}
              style={{
                minHeight: btnH,
                fontSize: isMicro ? 10.5 : 11.5,
                ...(isShuffle
                  ? {
                      backgroundColor: ACCENT_THEMES[accentColor].softBg,
                      borderColor: ACCENT_THEMES[accentColor].hex,
                      color: ACCENT_THEMES[accentColor].hex,
                    }
                  : {}),
              }}
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              <span>Ngẫu nhiên</span>
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              className={`rounded-2xl px-2 flex items-center justify-center gap-1.5 font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                repeatMode > 0 ? 'glass-surface text-white' : 'glass-chip text-zinc-200'
              }`}
              style={{
                minHeight: btnH,
                fontSize: isMicro ? 10.5 : 11.5,
                ...(repeatMode > 0
                  ? {
                      backgroundColor: ACCENT_THEMES[accentColor].softBg,
                      borderColor: ACCENT_THEMES[accentColor].hex,
                      color: ACCENT_THEMES[accentColor].hex,
                    }
                  : {}),
              }}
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

        {/* Watch Screen Wake Lock */}
        {wakeLockSupported && (
          <section>
            <button
              type="button"
              onClick={onToggleWakeLock}
              className={`w-full rounded-2xl px-3 flex items-center justify-between font-semibold cursor-pointer ${
                wakeLockEnabled
                  ? 'bg-amber-500/20 backdrop-blur-xl border border-amber-300/60 text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                  : 'glass-chip text-zinc-200'
              }`}
              style={{ minHeight: btnH, fontSize: isMicro ? 11 : 12 }}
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

        {/* Bluetooth Settings / Pairing */}
        <section>
          <PWAInstallButton
            compact={isMicro}
            height={btnH}
            fontSize={isMicro ? 11 : 12}
          />
        </section>

        {/* Social Links */}
        <section className="pt-1 border-t border-white/10">
          <div className="grid grid-cols-3 gap-1.5">
            <a
              href={SOCIAL_LINKS.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full glass-chip text-zinc-100 font-semibold flex items-center justify-center active:scale-95"
              style={{ height: btnH - 4, fontSize: isMicro ? 10 : 11 }}
            >
              Facebook
            </a>
            <a
              href={SOCIAL_LINKS.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full glass-chip text-zinc-100 font-semibold flex items-center justify-center active:scale-95"
              style={{ height: btnH - 4, fontSize: isMicro ? 10 : 11 }}
            >
              TikTok
            </a>
            <a
              href={SOCIAL_LINKS.zalo}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full glass-chip text-zinc-100 font-semibold flex items-center justify-center active:scale-95"
              style={{ height: btnH - 4, fontSize: isMicro ? 10 : 11 }}
            >
              Zalo
            </a>
          </div>
        </section>
      </div>

      {/* Popup 1: Chỉnh nhạc (Liquid Glass) */}
      {activePopup === 'tuner' && (
        <div
          className="absolute inset-0 z-[100] glass-backdrop flex items-center justify-center p-2"
          data-no-swipe="true"
          onClick={closePopup}
        >
          <div
            className={`w-full watch-scroll glass-modal text-left ${popupRadiusCls}`}
            style={{
              maxWidth: popupMaxW,
              maxHeight: popupMaxH,
              padding: popupPad,
              display: 'flex',
              flexDirection: 'column',
              gap: popupGap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div
                className="flex items-center gap-1.5 text-white font-bold leading-none"
                style={{ fontSize: isMicro ? 12 : isLarge ? 15 : 13.5 }}
              >
                <SlidersHorizontal
                  className="text-[#ff2e88] shrink-0"
                  style={{ width: isMicro ? 14 : 16, height: isMicro ? 14 : 16 }}
                />
                <span>Chỉnh nhạc</span>
              </div>
              <button
                type="button"
                onClick={closePopup}
                aria-label="Đóng"
                className="rounded-full glass-chip text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer hover:text-white active:scale-95"
                style={{ width: isMicro ? 24 : 28, height: isMicro ? 24 : 28 }}
              >
                <X style={{ width: isMicro ? 14 : 16, height: isMicro ? 14 : 16 }} />
              </button>
            </div>

            {/* 1. Volume Slider */}
            <div className="space-y-1.5 rounded-2xl glass-chip p-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="flex items-center gap-1.5 font-semibold text-zinc-100 cursor-pointer"
                  style={{ fontSize: labelSize }}
                  aria-label={volume === 0 ? 'Bật âm lượng' : 'Tắt tiếng'}
                >
                  {volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#ff2e88] shrink-0" />
                  )}
                  <span>Âm lượng</span>
                </button>
                <span
                  className="font-mono-num font-bold text-[#ff85b8]"
                  style={{ fontSize: labelSize }}
                >
                  {volume}%
                </span>
              </div>

              <div className="relative flex items-center h-6">
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-[#ff2e88] rounded-full transition-[width] duration-75 shadow-[0_0_8px_rgba(255,46,136,0.7)]"
                    style={{ width: `${volume}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={volume}
                  aria-label="Âm lượng"
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) lastNonZeroVolRef.current = v;
                    onChangeVolume(v);
                  }}
                  className="absolute inset-0 w-full h-full opacity-100 appearance-none bg-transparent cursor-pointer touch-none [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#ff2e88] [&::-webkit-slider-thumb]:shadow [&::-moz-range-track]:bg-transparent [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[#ff2e88]"
                />
              </div>
            </div>

            {!offlineMode && (
              <div
                className="rounded-xl bg-amber-500/14 border border-amber-300/35 px-2.5 py-1.5 text-amber-200 leading-snug text-center"
                style={{ fontSize: isCompactUI ? 9.5 : 10 }}
              >
                Đang nghe SoundCloud: EQ &amp; Tốc độ phát chỉ áp dụng cho nhạc <b>Offline (MP3)</b>.
              </div>
            )}

            {/* 2. EQ Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-white/75" style={{ fontSize: labelSize }}>
                  Bộ chỉnh âm (EQ)
                </p>
                <span
                  className={`font-semibold ${offlineMode ? 'text-emerald-300' : 'text-amber-300/90'}`}
                  style={{ fontSize: isCompactUI ? 9 : 9.5 }}
                >
                  {offlineMode ? 'Đang bật' : 'Chỉ Offline'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {EQ_OPTIONS.map((opt) => {
                  const active = eqPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeEq(opt.id)}
                      className={`rounded-full px-1.5 font-semibold border cursor-pointer transition-all active:scale-[0.97] whitespace-nowrap truncate ${
                        active
                          ? 'bg-[#ff2e88]/90 border-pink-200/55 glass-gloss text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_0_14px_rgba(255,46,136,0.45)]'
                          : 'glass-chip text-zinc-200'
                      }`}
                      style={{ height: optionH, fontSize: optionFontSize }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Playback Speed */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-white/75" style={{ fontSize: labelSize }}>
                  Tốc độ phát
                </p>
                <span
                  className={`font-semibold ${offlineMode ? 'text-emerald-300' : 'text-amber-300/90'}`}
                  style={{ fontSize: isCompactUI ? 9 : 9.5 }}
                >
                  {offlineMode ? 'Đang bật' : 'Chỉ Offline'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SPEED_OPTIONS.map((opt) => {
                  const active = playbackRate === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeSpeed(opt.value)}
                      className={`rounded-full font-mono-num font-semibold border cursor-pointer transition-all active:scale-[0.97] ${
                        active
                          ? 'bg-[#00f5d4]/90 border-cyan-100/65 glass-gloss text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_0_12px_rgba(0,245,212,0.4)]'
                          : 'glass-chip text-zinc-200'
                      }`}
                      style={{ height: optionH, fontSize: optionFontSize }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Sleep Timer (Hẹn giờ tắt nhạc) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p
                  className="font-semibold text-white/75 inline-flex items-center gap-1 truncate"
                  style={{ fontSize: labelSize }}
                >
                  <Timer className="w-3 h-3 text-[#ff2e88] shrink-0" />
                  <span className="truncate">Hẹn giờ tắt nhạc</span>
                </p>
                {sleepRemainingSec > 0 && (
                  <span
                    className="font-mono-num font-bold text-[#ff85b8] shrink-0"
                    style={{ fontSize: isMicro ? 9.5 : 10.5 }}
                  >
                    Còn {formatSleepCountdown(sleepRemainingSec)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {SLEEP_OPTIONS.map((opt) => {
                  const active = sleepTimerMinutes === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onSetSleepTimer(opt.value)}
                      className={`rounded-full font-semibold border cursor-pointer transition-all active:scale-[0.97] whitespace-nowrap ${
                        active
                          ? 'bg-[#ff2e88]/90 border-pink-200/55 glass-gloss text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_0_12px_rgba(255,46,136,0.45)]'
                          : 'glass-chip text-zinc-200'
                      }`}
                      style={{ height: optionH, fontSize: optionFontSize }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={closePopup}
              className="w-full rounded-full glass-chip text-white font-semibold cursor-pointer hover:bg-white/15 active:scale-[0.98] shrink-0"
              style={{ height: isMicro ? 34 : isLarge ? 42 : 38, fontSize: isMicro ? 11 : 12.5 }}
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Popup 2: Hiệu ứng (Liquid Glass) */}
      {activePopup === 'effects' && (
        <div
          className="absolute inset-0 z-[100] glass-backdrop flex items-center justify-center p-2"
          data-no-swipe="true"
          onClick={closePopup}
        >
          <div
            className={`w-full watch-scroll glass-modal text-left ${popupRadiusCls}`}
            style={{
              maxWidth: popupMaxW,
              maxHeight: popupMaxH,
              padding: popupPad,
              display: 'flex',
              flexDirection: 'column',
              gap: popupGap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div
                className="flex items-center gap-1.5 text-white font-bold leading-none"
                style={{ fontSize: isMicro ? 12 : isLarge ? 15 : 13.5 }}
              >
                <Sparkles
                  className="text-[#00f5d4] shrink-0"
                  style={{ width: isMicro ? 14 : 16, height: isMicro ? 14 : 16 }}
                />
                <span>Hiệu ứng</span>
              </div>
              <button
                type="button"
                onClick={closePopup}
                aria-label="Đóng"
                className="rounded-full glass-chip text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer hover:text-white active:scale-95"
                style={{ width: isMicro ? 24 : 28, height: isMicro ? 24 : 28 }}
              >
                <X style={{ width: isMicro ? 14 : 16, height: isMicro ? 14 : 16 }} />
              </button>
            </div>

            {/* 1. Background Effects (5 quick buttons: 3 + 2 balanced grid) */}
            <div className="space-y-1.5">
              <p className="font-semibold text-white/75" style={{ fontSize: labelSize }}>
                Hiệu ứng nền
              </p>
              <div className="grid grid-cols-6 gap-1.5">
                {BG_EFFECT_OPTIONS.map((opt, idx) => {
                  const active = bgEffect === opt.id;
                  const spanCls = idx < 3 ? 'col-span-2' : 'col-span-3';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeBgEffect(opt.id)}
                      className={`${spanCls} rounded-full px-1 font-semibold border cursor-pointer transition-all active:scale-[0.97] whitespace-nowrap truncate ${
                        active
                          ? 'bg-[#00f5d4]/90 border-cyan-100/70 glass-gloss text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_0_12px_rgba(0,245,212,0.42)]'
                          : 'glass-chip text-zinc-200'
                      }`}
                      style={{ height: optionH, fontSize: optionFontSize }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Primary Accent Color (4 glowing circular dots) */}
            <div className="space-y-2 rounded-2xl glass-chip p-2.5">
              <p className="font-semibold text-white/75" style={{ fontSize: labelSize }}>
                Màu chủ đạo
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {ACCENT_LIST.map((acc) => {
                  const active = accentColor === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onChangeAccent(acc.id)}
                      aria-label={acc.label}
                      title={acc.label}
                      className="flex flex-col items-center gap-1 cursor-pointer active:scale-95 transition-transform"
                    >
                      <span
                        className={`rounded-full flex items-center justify-center transition-all ${
                          active ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : 'opacity-80'
                        }`}
                        style={{
                          width: dotSize,
                          height: dotSize,
                          backgroundColor: acc.hex,
                          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.5), 0 0 ${active ? 16 : 9}px ${acc.glow}`,
                        }}
                      />
                      <span
                        className={`leading-none font-medium whitespace-nowrap ${
                          active ? 'text-white' : 'text-zinc-300/80'
                        }`}
                        style={{ fontSize: isMicro ? 9 : 10 }}
                      >
                        {isMicro ? acc.shortLabel : acc.label.replace(' Neon', '')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={closePopup}
              className="w-full rounded-full glass-chip text-white font-semibold cursor-pointer hover:bg-white/15 active:scale-[0.98] shrink-0"
              style={{ height: isMicro ? 34 : isLarge ? 42 : 38, fontSize: isMicro ? 11 : 12.5 }}
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Popup 3: Nghe chung (Liquid Glass) */}
      {activePopup === 'listen' && (
        <div
          className="absolute inset-0 z-[100] glass-backdrop flex items-center justify-center p-2"
          data-no-swipe="true"
          onClick={closePopup}
        >
          <div
            className={`w-full watch-scroll glass-modal text-left ${popupRadiusCls}`}
            style={{
              maxWidth: popupMaxW,
              maxHeight: popupMaxH,
              padding: popupPad,
              display: 'flex',
              flexDirection: 'column',
              gap: popupGap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with online dot */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div
                className="flex items-center gap-1.5 text-white font-bold leading-none"
                style={{ fontSize: isMicro ? 12 : isLarge ? 15 : 13.5 }}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse shrink-0" />
                <Headphones
                  className="text-fuchsia-300 shrink-0"
                  style={{ width: isMicro ? 14 : 16, height: isMicro ? 14 : 16 }}
                />
                <span>Nghe chung</span>
              </div>
              <button
                type="button"
                onClick={closePopup}
                aria-label="Đóng"
                className="rounded-full glass-chip text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer hover:text-white active:scale-95"
                style={{ width: isMicro ? 24 : 28, height: isMicro ? 24 : 28 }}
              >
                <X style={{ width: isMicro ? 14 : 16, height: isMicro ? 14 : 16 }} />
              </button>
            </div>

            {/* 1. Your 4-digit Room Code + Copy button */}
            <div className="flex items-center justify-between gap-2 rounded-2xl glass-chip px-2.5 py-2">
              <div className="min-w-0">
                <p className="text-white/65 font-medium leading-none" style={{ fontSize: isMicro ? 9 : 10 }}>
                  {isSyncedOtherRoom ? 'Đang đồng bộ phòng' : 'Mã phòng của bạn'}
                </p>
                <p
                  className="font-mono-num font-bold text-white tracking-wider mt-1 leading-none"
                  style={{ fontSize: isMicro ? 14 : isLarge ? 18 : 16 }}
                >
                  ID: {displayRoomCode}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Sao chép mã phòng"
                className={`rounded-full px-2.5 font-semibold border flex items-center gap-1 cursor-pointer active:scale-95 shrink-0 transition-colors ${
                  copied
                    ? 'bg-emerald-500/22 border-emerald-300/60 text-emerald-200'
                    : 'glass-chip text-zinc-100 hover:bg-white/15'
                }`}
                style={{ height: isMicro ? 28 : 32, fontSize: isMicro ? 10 : 11 }}
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{copied ? 'Đã chép' : 'Copy'}</span>
              </button>
            </div>

            {/* 2. Join Room Input + Pink "Vào" button OR Red/Orange "Rời phòng" button when synced */}
            <form onSubmit={handleJoinSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Nhập mã phòng..."
                className="flex-1 min-w-0 rounded-full glass-input px-3 text-white placeholder:text-white/45 font-mono-num focus:outline-none focus:border-[#ff2e88]"
                style={{ height: optionH, fontSize: isMicro ? 10.5 : 11.5 }}
              />
              {showProminentLeave && roomInput.length < 4 ? (
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="rounded-full px-2.5 bg-gradient-to-r from-red-500 to-orange-500 border border-red-200/60 glass-gloss text-white font-bold cursor-pointer active:scale-95 shrink-0 flex items-center gap-1 whitespace-nowrap shadow-[0_0_12px_rgba(239,68,68,0.45)]"
                  style={{ height: optionH, fontSize: isMicro ? 10 : 11 }}
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Rời phòng</span>
                </button>
              ) : (
                <button
                  type="submit"
                  className="rounded-full px-3 bg-[#ff2e88]/90 border border-pink-200/55 glass-gloss text-white font-bold cursor-pointer active:scale-95 shrink-0 shadow-[0_0_12px_rgba(255,46,136,0.45)]"
                  style={{ height: optionH, fontSize: isMicro ? 10.5 : 11.5 }}
                >
                  Vào
                </button>
              )}
            </form>

            {/* 3. Connection Status: 2 Avatars + Glowing Soundwave Bridge */}
            <div className="rounded-2xl glass-chip px-2.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                {/* Host / You Avatar */}
                <div className="flex flex-col items-center gap-1 min-w-0 flex-1">
                  <div
                    className="rounded-full flex items-center justify-center font-bold text-white border border-fuchsia-300/60"
                    style={{
                      width: avatarSize,
                      height: avatarSize,
                      fontSize: isMicro ? 10 : 11,
                      background: 'linear-gradient(135deg, #9333ea, #ff2e88)',
                      boxShadow: '0 0 12px rgba(217, 70, 239, 0.45)',
                    }}
                  >
                    1C
                  </div>
                  <span
                    className="font-semibold text-white truncate max-w-full leading-tight"
                    style={{ fontSize: isMicro ? 9 : 10 }}
                  >
                    1chai65 {isHost ? '· host' : ''}
                  </span>
                </div>

                {/* Glowing Animated Soundwave Connector */}
                <div className="flex items-center justify-center gap-1 shrink-0 px-1">
                  {isPeerConnected ? (
                    [0.5, 1, 0.7, 1, 0.55].map((h, i) => (
                      <span
                        key={i}
                        className="w-[3px] rounded-full sync-wave-bar"
                        style={{
                          height: Math.round((isMicro ? 14 : 18) * h),
                          background: i % 2 === 0 ? '#00f5d4' : '#ff2e88',
                          boxShadow:
                            i % 2 === 0
                              ? '0 0 8px rgba(0,245,212,0.85)'
                              : '0 0 8px rgba(255,46,136,0.85)',
                          animationDelay: `${i * 0.12}s`,
                        }}
                      />
                    ))
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
                      <span className="w-6 border-t border-dashed border-zinc-600" />
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
                    </div>
                  )}
                </div>

                {/* Friend Avatar */}
                <div className="flex flex-col items-center gap-1 min-w-0 flex-1">
                  <div
                    className={`rounded-full flex items-center justify-center border ${
                      isPeerConnected
                        ? 'border-cyan-200/80 text-black'
                        : 'border-white/15 bg-zinc-900 text-zinc-500'
                    }`}
                    style={{
                      width: avatarSize,
                      height: avatarSize,
                      ...(isPeerConnected
                        ? {
                            background: 'linear-gradient(135deg, #00f5d4, #38bdf8)',
                            boxShadow: '0 0 12px rgba(0, 245, 212, 0.45)',
                          }
                        : {}),
                    }}
                  >
                    <Users style={{ width: isMicro ? 13 : 16, height: isMicro ? 13 : 16 }} />
                  </div>
                  <span
                    className={`truncate max-w-full leading-tight font-semibold ${
                      isPeerConnected ? 'text-emerald-300' : 'text-zinc-400'
                    }`}
                    style={{ fontSize: isMicro ? 9 : 10 }}
                  >
                    {isPeerConnected ? 'Bạn bè · Đồng bộ' : 'Chờ bạn bè...'}
                  </span>
                </div>
              </div>
              {isPeerConnected && (
                <p
                  className="text-center text-emerald-300/90 font-medium mt-1.5 leading-none"
                  style={{ fontSize: isMicro ? 9 : 9.5 }}
                >
                  Đang đồng bộ thời gian thực
                </p>
              )}
            </div>

            {/* Footer: Close (+ prominent Leave button if not already shown above) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {isRoomActive && !(showProminentLeave && roomInput.length < 4) && (
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="rounded-full px-2.5 bg-red-500/18 border border-red-300/45 text-red-200 font-semibold cursor-pointer hover:bg-red-500/28 active:scale-[0.98] shrink-0 flex items-center gap-1 whitespace-nowrap"
                  style={{ height: isMicro ? 34 : isLarge ? 42 : 38, fontSize: isMicro ? 10 : 11 }}
                >
                  <LogOut className="w-3 h-3 shrink-0" />
                  <span>Rời phòng</span>
                </button>
              )}
              <button
                type="button"
                onClick={closePopup}
                className="flex-1 rounded-full glass-chip text-white font-semibold cursor-pointer hover:bg-white/15 active:scale-[0.98]"
                style={{ height: isMicro ? 34 : isLarge ? 42 : 38, fontSize: isMicro ? 11 : 12.5 }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 4: Tải APK (Liquid Glass QR Download) */}
      {activePopup === 'apk' && (
        <div
          className="absolute inset-0 z-[100] glass-backdrop flex items-center justify-center p-2"
          data-no-swipe="true"
          onClick={closePopup}
        >
          <div
            className={`w-full watch-scroll glass-modal text-left ${popupRadiusCls}`}
            style={{
              maxWidth: popupMaxW,
              maxHeight: m.round ? '80%' : '92%',
              padding: popupPad,
              display: 'flex',
              flexDirection: 'column',
              gap: isCompactUI ? 6 : popupGap,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div
                className="flex items-center gap-1.5 text-white font-bold leading-none"
                style={{ fontSize: isMicro ? 12 : isLarge ? 15 : 13.5 }}
              >
                <Download
                  className="text-sky-300 shrink-0"
                  style={{ width: isMicro ? 14 : 16, height: isMicro ? 14 : 16 }}
                />
                <span>Tải APK</span>
              </div>
              <button
                type="button"
                onClick={closePopup}
                aria-label="Đóng"
                className="rounded-full glass-chip text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer hover:text-white active:scale-95"
                style={{ width: isMicro ? 24 : 28, height: isMicro ? 24 : 28 }}
              >
                <X style={{ width: isMicro ? 14 : 16, height: isMicro ? 14 : 16 }} />
              </button>
            </div>

            {/* Segmented Tab Switcher: Mã QR / Hướng dẫn */}
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-full glass-chip shrink-0">
              <button
                type="button"
                onClick={() => setApkTab('qr')}
                className={`rounded-full font-semibold cursor-pointer transition-all whitespace-nowrap ${
                  apkTab === 'qr'
                    ? 'bg-sky-500/35 text-sky-100 border border-sky-300/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                    : 'text-white/60 hover:text-white border border-transparent'
                }`}
                style={{ height: isCompactUI ? 26 : 30, fontSize: isCompactUI ? 10 : 11 }}
              >
                Mã QR
              </button>
              <button
                type="button"
                onClick={() => setApkTab('guide')}
                className={`rounded-full font-semibold cursor-pointer transition-all whitespace-nowrap ${
                  apkTab === 'guide'
                    ? 'bg-cyan-500/30 text-cyan-100 border border-cyan-300/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                    : 'text-white/60 hover:text-white border border-transparent'
                }`}
                style={{ height: isCompactUI ? 26 : 30, fontSize: isCompactUI ? 10 : 11 }}
              >
                Android &amp; Wear OS
              </button>
            </div>

            {apkTab === 'qr' ? (
              <>
                {/* High-Contrast Crisp White Square QR Card */}
                <div className="flex flex-col items-center justify-center gap-2">
                  <div
                    className="rounded-2xl bg-white flex items-center justify-center shadow-[0_0_24px_rgba(14,165,233,0.3)]"
                    style={{
                      padding: isMicro ? 7 : 10,
                      width: qrSize + (isMicro ? 14 : 20),
                      height: qrSize + (isMicro ? 14 : 20),
                    }}
                  >
                    <QRCodeSVG
                      value={APK_DOWNLOAD_URL}
                      size={qrSize}
                      level="M"
                      bgColor="#ffffff"
                      fgColor="#000000"
                    />
                  </div>

                  {/* Version Info */}
                  <div className="text-center space-y-1.5 max-w-full px-1">
                    <p
                      className="text-zinc-200 font-medium leading-snug"
                      style={{ fontSize: isMicro ? 9.5 : isLarge ? 11.5 : 10.5 }}
                    >
                      Quét mã để tải bản cập nhật mới nhất
                    </p>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold border border-cyan-300/45 bg-sky-500/20 text-cyan-200 shadow-[0_0_12px_rgba(0,245,212,0.28)] whitespace-nowrap"
                      style={{ fontSize: isMicro ? 9 : 10 }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00f5d4] shadow-[0_0_6px_#00f5d4] animate-pulse shrink-0" />
                      <span>Mới nhất · Android &amp; Wear OS</span>
                    </span>
                  </div>
                </div>

                {/* Primary Actions: Direct Download + Copy Link + Close */}
                <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                  <a
                    href={APK_DOWNLOAD_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 rounded-full border border-sky-100/55 glass-gloss text-white font-bold flex items-center justify-center gap-1 active:scale-[0.98] transition-transform whitespace-nowrap"
                    style={{
                      height: isMicro ? 34 : isLarge ? 42 : 38,
                      fontSize: isMicro ? 10 : isLarge ? 12 : 11,
                      background: 'linear-gradient(135deg, rgba(37,99,235,0.92) 0%, rgba(14,165,233,0.9) 55%, rgba(0,245,212,0.9) 100%)',
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.48), 0 0 14px rgba(14, 165, 233, 0.45)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Tải trực tiếp</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyApkLink}
                    aria-label="Sao chép link APK"
                    title="Sao chép link APK"
                    className={`rounded-full px-2.5 border font-semibold cursor-pointer active:scale-[0.98] flex items-center justify-center shrink-0 transition-colors ${
                      copiedApk
                        ? 'bg-emerald-500/22 border-emerald-300/60 text-emerald-200'
                        : 'glass-chip text-white hover:bg-white/15'
                    }`}
                    style={{ height: isMicro ? 34 : isLarge ? 42 : 38 }}
                  >
                    {copiedApk ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={closePopup}
                    className="rounded-full px-2.5 glass-chip text-white font-semibold cursor-pointer hover:bg-white/15 active:scale-[0.98] shrink-0"
                    style={{ height: isMicro ? 34 : isLarge ? 42 : 38, fontSize: isMicro ? 10 : 11 }}
                  >
                    Đóng
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                {/* Android / SIM Smartwatch Guide */}
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2 space-y-1">
                  <p
                    className="font-bold text-white"
                    style={{ fontSize: isCompactUI ? 10 : 11 }}
                  >
                    Đồng hồ Android lắp SIM (cài thẳng APK)
                  </p>
                  <p
                    className="text-sky-300/90 leading-snug"
                    style={{ fontSize: isCompactUI ? 9 : 9.5 }}
                  >
                    Kospet · Lemfo · Zeblaze · Rogbid · Ultra Android (1.8&quot;–3.5&quot;)
                  </p>
                  <ol
                    className="text-zinc-300 leading-snug list-decimal list-inside space-y-0.5"
                    style={{ fontSize: isCompactUI ? 9.5 : 10.5 }}
                  >
                    <li>Tải file APK hoặc gửi qua Bluetooth (Android)</li>
                    <li>Bật cho phép cài ứng dụng không rõ nguồn gốc</li>
                    <li>Mở file <span className="text-sky-300 font-medium">.apk</span> và bấm Cài đặt</li>
                  </ol>
                </div>

                {/* Wear OS / Huawei / Xiaomi (Wi-Fi ADB) Guide */}
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2 space-y-1.5">
                  <p
                    className="font-bold text-cyan-300"
                    style={{ fontSize: isCompactUI ? 10 : 11 }}
                  >
                    Wear OS / Huawei / Xiaomi (chung Wi-Fi)
                  </p>
                  <div
                    className="text-zinc-300 leading-snug space-y-0.5"
                    style={{ fontSize: isCompactUI ? 9 : 9.5 }}
                  >
                    <p>
                      <span className="text-white font-semibold">Xiaomi:</span> Watch 2, Watch 2 Pro, Watch 5
                    </p>
                    <p>
                      <span className="text-white font-semibold">Huawei:</span> Watch 2, Watch 3/3 Pro, Watch 4/4 Pro
                    </p>
                    <p>
                      <span className="text-white font-semibold">Wear OS khác:</span> Galaxy Watch 4/5/6/7/Ultra, Pixel Watch, TicWatch, OnePlus Watch
                    </p>
                  </div>
                  <ol
                    className="text-zinc-300 leading-snug list-decimal list-inside space-y-0.5 pt-0.5 border-t border-white/10"
                    style={{ fontSize: isCompactUI ? 9.5 : 10.5 }}
                  >
                    <li>Bật <b>Gỡ lỗi ADB qua Wi-Fi</b> trong Cài đặt</li>
                    <li>Kết nối điện thoại Android &amp; đồng hồ cùng Wi-Fi</li>
                    <li>Mở app bên dưới, nhập IP rồi chọn file APK để cài</li>
                  </ol>

                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <a
                      href={BUGJAEGER_STORE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg px-1.5 border border-cyan-300/40 bg-cyan-500/15 text-cyan-200 font-semibold flex items-center justify-center gap-1 active:scale-[0.97] whitespace-nowrap truncate"
                      style={{ height: isCompactUI ? 30 : 34, fontSize: isCompactUI ? 9.5 : 10.5 }}
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">Bugjaeger</span>
                    </a>
                    <a
                      href={WEAR_INSTALLER_STORE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg px-1.5 border border-sky-300/40 bg-sky-500/15 text-sky-200 font-semibold flex items-center justify-center gap-1 active:scale-[0.97] whitespace-nowrap truncate"
                      style={{ height: isCompactUI ? 30 : 34, fontSize: isCompactUI ? 9.5 : 10.5 }}
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">Wear Installer</span>
                    </a>
                  </div>
                </div>

                {/* Bluetooth Media-Control Note for Non-APK Watches */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 px-2 py-1.5">
                  <p
                    className="text-zinc-400 leading-snug"
                    style={{ fontSize: isCompactUI ? 9 : 9.5 }}
                  >
                    <span className="text-zinc-200 font-semibold">Điều khiển qua Bluetooth từ điện thoại:</span>{' '}
                    Huawei Watch GT/Fit, Honor, Xiaomi Watch S, Redmi Watch, Amazfit.
                  </p>
                </div>

                {/* Copy APK Link + Close */}
                <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={handleCopyApkLink}
                    className={`flex-1 rounded-full border font-bold flex items-center justify-center gap-1 cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                      copiedApk
                        ? 'bg-emerald-500/22 border-emerald-300/60 text-emerald-200'
                        : 'bg-sky-500/24 border-sky-300/50 glass-gloss text-sky-100 hover:bg-sky-500/35'
                    }`}
                    style={{ height: isMicro ? 32 : isLarge ? 40 : 36, fontSize: isCompactUI ? 10 : 11 }}
                  >
                    {copiedApk ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{copiedApk ? 'Đã chép link' : 'Copy link APK'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={closePopup}
                    className="rounded-full px-3 glass-chip text-white font-semibold cursor-pointer hover:bg-white/15 active:scale-[0.98] shrink-0"
                    style={{ height: isMicro ? 32 : isLarge ? 40 : 36, fontSize: isCompactUI ? 10 : 11 }}
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Popup 5: Buồng lái HUD (Futuristic Speedometer & Windshield Projection) */}
      {activePopup === 'hud' && (
        <CockpitHudModal
          currentSong={currentSong}
          isPlaying={isPlaying}
          progressRatio={progressRatio}
          accentColor={accentColor}
          wakeLockEnabled={wakeLockEnabled}
          wakeLockSupported={wakeLockSupported}
          onTogglePlay={onTogglePlay}
          onPrev={onPrev}
          onNext={onNext}
          onToggleWakeLock={onToggleWakeLock}
          onClose={closePopup}
          onToast={onToast}
        />
      )}
    </>
  );
};


