import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Disc3,
  ListMusic,
  LogOut,
  MessageCircle,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import {
  WatchMetricsProvider,
  useWatchMetrics,
} from '../context/WatchMetricsContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useRotaryCrown } from '../hooks/useRotaryCrown';
import { AccentColor, WatchTab } from '../types/music';
import { ACCENT_THEMES } from '../utils/musicUtils';
import { RotaryHud } from './RotaryHud';

interface WatchShellProps {
  activeTab: WatchTab;
  onChangeTab: (tab: WatchTab) => void;
  offlineMode: boolean;
  chatUnread: number;
  round: boolean;
  toast: string | null;
  accentColor?: AccentColor;
  listenTogetherActive?: boolean;
  listenTogetherRoomId?: string | null;
  onLeaveListenTogether?: () => void;
  sleepTimerActive?: boolean;
  volume?: number;
  onChangeVolume?: (nextVol: number) => void;
  children: React.ReactNode;
}

const TAB_ORDER: WatchTab[] = ['player', 'playlist', 'chat', 'menu'];

const WatchShellInner: React.FC<{
  activeTab: WatchTab;
  onChangeTab: (tab: WatchTab) => void;
  offlineMode: boolean;
  chatUnread: number;
  toast: string | null;
  accentColor: AccentColor;
  listenTogetherActive: boolean;
  listenTogetherRoomId: string | null;
  onLeaveListenTogether?: () => void;
  sleepTimerActive: boolean;
  volume: number;
  onChangeVolume?: (nextVol: number) => void;
  children: React.ReactNode;
}> = ({
  activeTab,
  onChangeTab,
  offlineMode,
  chatUnread,
  toast,
  accentColor,
  listenTogetherActive,
  listenTogetherRoomId,
  onLeaveListenTogether,
  sleepTimerActive,
  volume,
  onChangeVolume,
  children,
}) => {
  const m = useWatchMetrics();
  const [confirmLeaveRoom, setConfirmLeaveRoom] = useState(false);
  const isOnline = useOnlineStatus();
  const [clockText, setClockText] = useState('');
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(
    null,
  );
  const shellRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const noopVol = useRef<(v: number) => void>(() => {});
  const rotary = useRotaryCrown({
    containerRef: shellRef,
    activeTab,
    round: m.round,
    volume,
    onChangeVolume: onChangeVolume ?? noopVol.current,
  });

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockText(
        `${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes(),
        ).padStart(2, '0')}`,
      );
    };
    updateClock();
    const id = setInterval(updateClock, 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener: (ev: string, cb: () => void) => void;
        removeEventListener: (ev: string, cb: () => void) => void;
      }>;
    };
    if (!nav.getBattery) return;
    let mounted = true;
    let battRef: Awaited<ReturnType<NonNullable<typeof nav.getBattery>>> | null = null;
    const sync = () => {
      if (mounted && battRef) {
        setBattery({
          level: Math.round(battRef.level * 100),
          charging: battRef.charging,
        });
      }
    };
    nav
      .getBattery()
      .then((b) => {
        if (!mounted) return;
        battRef = b;
        sync();
        b.addEventListener('levelchange', sync);
        b.addEventListener('chargingchange', sync);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (battRef) {
        battRef.removeEventListener('levelchange', sync);
        battRef.removeEventListener('chargingchange', sync);
      }
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    rotary.onBezelTouchStart(e);
    const target = e.target as HTMLElement;
    if (target.closest('[data-no-swipe="true"]')) {
      swipeStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (rotary.onBezelTouchMove(e)) {
      swipeStartRef.current = null;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (rotary.onBezelTouchEnd()) {
      swipeStartRef.current = null;
      return;
    }
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const idx = TAB_ORDER.indexOf(activeTab);
      if (dx < 0 && idx < TAB_ORDER.length - 1) {
        onChangeTab(TAB_ORDER[idx + 1]);
      } else if (dx > 0 && idx > 0) {
        onChangeTab(TAB_ORDER[idx - 1]);
      }
    }
  };

  const navItems: {
    id: WatchTab;
    label: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    badge?: number;
  }[] = [
    { id: 'player', label: 'Phát', icon: Disc3 },
    { id: 'playlist', label: 'Nhạc', icon: ListMusic },
    { id: 'chat', label: 'Chat', icon: MessageCircle, badge: chatUnread },
    { id: 'menu', label: 'Thêm', icon: SlidersHorizontal },
  ];

  const headerPadTop = m.round
    ? Math.max(14, Math.round(m.height * 0.048))
    : m.tier === 'micro'
      ? 4
      : m.tier === 'large'
        ? 10
        : 7;
  const dockPadBottom = m.round
    ? Math.max(14, Math.round(m.height * 0.042))
    : m.tier === 'micro'
      ? 2
      : 6;

  const accent = ACCENT_THEMES[accentColor];
  const counterGlow =
    accentColor === 'cyan'
      ? 'rgba(168, 85, 247, 0.28)'
      : accentColor === 'amber'
        ? 'rgba(255, 46, 136, 0.24)'
        : accentColor === 'purple'
          ? 'rgba(0, 245, 212, 0.24)'
          : 'rgba(0, 245, 212, 0.24)';

  return (
    <div
      ref={shellRef}
      className="relative flex flex-col w-full h-full bg-black text-white overflow-hidden select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        rotary.onBezelTouchEnd();
        swipeStartRef.current = null;
      }}
    >
      {/* Subtle refractive ambient light pools for Liquid Glass optical depth on OLED black */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        <div
          className="liquid-ambient-orb liquid-orb-a"
          style={{
            width: '74%',
            height: '52%',
            top: '-10%',
            left: '-14%',
            background: `radial-gradient(circle, ${accent.glow} 0%, transparent 72%)`,
          }}
        />
        <div
          className="liquid-ambient-orb liquid-orb-b"
          style={{
            width: '78%',
            height: '56%',
            bottom: '-8%',
            right: '-18%',
            background: `radial-gradient(circle, ${counterGlow} 0%, transparent 72%)`,
          }}
        />
      </div>

      {/* Watch OLED Status Bar */}
      <header
        className={`relative z-10 flex items-center shrink-0 ${
          m.round ? 'justify-center gap-2' : 'justify-between'
        }`}
        style={{
          paddingTop: headerPadTop,
          paddingBottom: m.round ? 2 : m.tier === 'micro' ? 2 : 4,
          paddingLeft: m.round ? m.roundHeaderPadX : m.padX,
          paddingRight: m.round ? m.roundHeaderPadX : m.padX,
        }}
      >
        {m.showHeaderBrand && (
          listenTogetherActive && activeTab === 'player' ? (
            <button
              type="button"
              data-no-swipe="true"
              onClick={() => setConfirmLeaveRoom(true)}
              aria-label="Chạm để rời phòng nghe chung"
              title="Chạm để thoát phòng nghe chung"
              className="inline-flex items-center gap-1 font-semibold text-emerald-200 bg-emerald-500/20 backdrop-blur-xl border border-emerald-300/45 rounded-full px-2 py-0.5 hover:bg-emerald-500/30 active:scale-95 transition-all cursor-pointer whitespace-nowrap truncate max-w-[62%] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_0_12px_rgba(52,211,153,0.25)]"
              style={{ fontSize: m.tier === 'micro' ? 9 : m.tier === 'large' ? 11.5 : 10 }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shadow-[0_0_6px_#34d399] animate-pulse shrink-0" />
              <span className="truncate">
                {m.tier === 'micro' ? 'Nghe chung' : 'Đang nghe chung'}
              </span>
            </button>
          ) : m.round ? (
            <span
              className="font-bold tracking-tight text-white/90 whitespace-nowrap shrink-0"
              style={{ fontSize: 10.5 }}
            >
              1chai65
            </span>
          ) : (
            <span
              className="font-bold tracking-tight text-white/95 whitespace-nowrap truncate"
              style={{ fontSize: m.tier === 'micro' ? 10 : m.tier === 'large' ? 13 : 11 }}
            >
              1chai65
              <span className="text-white/35 font-normal mx-1">·</span>
              <span
                className="text-white/65 font-medium"
                style={{ fontSize: m.tier === 'micro' ? 9 : m.tier === 'large' ? 11.5 : 10 }}
              >
                {offlineMode ? 'Offline' : 'Online'}
              </span>
            </span>
          )
        )}

        <div
          className="flex items-center gap-1.5 font-mono-num font-semibold text-white/90 shrink-0"
          style={{ fontSize: m.tier === 'micro' ? 10 : m.tier === 'large' ? 12.5 : 11 }}
        >
          {sleepTimerActive && activeTab === 'player' && (
            <Timer
              aria-label="Đang hẹn giờ tắt nhạc"
              className="text-[#ff85b8] shrink-0"
              style={{ width: m.tier === 'micro' ? 11 : 13, height: m.tier === 'micro' ? 11 : 13 }}
            />
          )}
          <span>{clockText}</span>
          {battery && (
            <span className="inline-flex items-center gap-0.5 text-white/60" style={{ fontSize: m.tier === 'micro' ? 9 : 10 }}>
              {battery.charging && (
                <BatteryCharging className="w-3 h-3 text-emerald-400" />
              )}
              <span>{battery.level}%</span>
            </span>
          )}
        </div>
      </header>

      {/* Active Watch Screen Content */}
      <main className="relative z-10 flex-1 min-h-0 overflow-hidden">{children}</main>

      {/* Curved Bezel / Rotary Crown HUD (appears only while rotating) */}
      <RotaryHud
        accentColor={accentColor}
        volumeVisible={rotary.volumeHudVisible}
        volumeValue={rotary.volumeHudValue}
        scrollHud={rotary.scrollHud}
      />

      {/* Offline Mode Indicator (only visible when disconnected) */}
      {!isOnline && !toast && (
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-40 px-2.5 py-1 rounded-full bg-amber-400/85 backdrop-blur-xl border border-amber-200/50 text-black font-semibold flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_8px_20px_rgba(0,0,0,0.45)] whitespace-nowrap"
          style={{
            bottom: m.dockHeight + dockPadBottom + 8,
            fontSize: m.tier === 'micro' ? 9.5 : 10.5,
          }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
          <span>Offline · Đang dùng bản lưu</span>
        </div>
      )}

      {/* Toast Notification inside watch viewport */}
      {toast && (
        <div
          className="pointer-events-none absolute left-1/2 z-50 px-3 py-1.5 rounded-full glass-modal text-white font-medium text-center animate-toast-pop truncate"
          style={{
            maxWidth: m.round ? '78%' : '88%',
            bottom: m.dockHeight + dockPadBottom + (m.round ? 12 : 10),
            fontSize: m.round ? 10 : m.tier === 'micro' ? 10 : 11,
            borderColor: `${accent.hex}88`,
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.4), 0 0 18px ${accent.softBg}, 0 10px 24px rgba(0,0,0,0.65)`,
          }}
        >
          {toast}
        </div>
      )}

      {/* Quick Exit Listen-Together Confirmation Modal */}
      {confirmLeaveRoom && listenTogetherActive && (
        <div
          className="absolute inset-0 z-[120] glass-backdrop flex items-center justify-center p-3"
          data-no-swipe="true"
          onClick={() => setConfirmLeaveRoom(false)}
        >
          <div
            className={`w-full glass-modal p-3.5 text-center space-y-2.5 ${
              m.round ? 'rounded-[28px]' : 'rounded-[24px]'
            }`}
            style={{ maxWidth: m.round ? m.roundModalMaxW : 270 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto w-9 h-9 rounded-full bg-gradient-to-br from-red-500/30 to-orange-500/25 border border-red-300/50 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
              <LogOut className="w-4 h-4 text-red-300" />
            </div>
            <div className="space-y-1">
              <p
                className="font-bold text-white leading-tight"
                style={{ fontSize: m.tier === 'micro' ? 12 : 13.5 }}
              >
                Rời phòng nghe chung?
              </p>
              <p
                className="text-zinc-300/85 leading-snug"
                style={{ fontSize: m.tier === 'micro' ? 10 : 11 }}
              >
                Ngắt đồng bộ
                {listenTogetherRoomId ? ` phòng ID ${listenTogetherRoomId}` : ''} để quay về nghe độc lập.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setConfirmLeaveRoom(false)}
                className="flex-1 rounded-full glass-chip text-zinc-100 font-semibold cursor-pointer active:scale-95"
                style={{ height: m.tier === 'micro' ? 32 : 36, fontSize: m.tier === 'micro' ? 10.5 : 11.5 }}
              >
                Ở lại
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLeaveRoom(false);
                  onLeaveListenTogether?.();
                }}
                className="flex-1 rounded-full bg-gradient-to-r from-red-500 to-orange-500 border border-red-200/60 text-white font-bold cursor-pointer active:scale-95 glass-gloss shadow-[0_0_14px_rgba(239,68,68,0.45)]"
                style={{ height: m.tier === 'micro' ? 32 : 36, fontSize: m.tier === 'micro' ? 10.5 : 11.5 }}
              >
                Rời phòng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Liquid Glass Bottom Pill Dock */}
      <div
        className="relative z-10 shrink-0"
        style={{
          paddingLeft: m.round ? m.roundDockPadX : m.tier === 'micro' ? 6 : 10,
          paddingRight: m.round ? m.roundDockPadX : m.tier === 'micro' ? 6 : 10,
          paddingTop: m.round ? 2 : m.tier === 'micro' ? 2 : 4,
          paddingBottom: m.round
            ? dockPadBottom
            : `max(${dockPadBottom}px, env(safe-area-inset-bottom))`,
        }}
      >
        <nav
          aria-label="Điều hướng đồng hồ"
          className="grid grid-cols-4 items-center glass-dock rounded-full p-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isActive && item.id !== 'player') {
                    onChangeTab('player');
                  } else {
                    onChangeTab(item.id);
                  }
                }}
                aria-label={item.label}
                className={`relative flex flex-col items-center justify-center rounded-full transition-all duration-200 cursor-pointer gap-0.5 active:scale-95 ${
                  isActive ? '' : 'text-white/60 hover:text-white/90'
                }`}
                style={{
                  height: Math.max(30, m.dockHeight - 12),
                  ...(isActive
                    ? {
                        color: accent.hex,
                        background: `linear-gradient(180deg, rgba(255,255,255,0.22) 0%, ${accent.softBg} 100%)`,
                        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.42), 0 0 14px ${accent.softBg}`,
                        border: '1px solid rgba(255,255,255,0.22)',
                      }
                    : { border: '1px solid transparent' }),
                }}
              >
                <span className="relative">
                  <Icon style={{ width: m.dockIcon, height: m.dockIcon }} />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center font-mono-num shadow-[0_0_8px_rgba(239,68,68,0.65)]">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </span>
                {m.showDockLabels && (
                  <span
                    className="font-semibold leading-none whitespace-nowrap"
                    style={{ fontSize: m.tier === 'large' ? 10.5 : 9.5 }}
                  >
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

export const WatchShell: React.FC<WatchShellProps> = ({
  round,
  accentColor = 'pink',
  listenTogetherActive = false,
  listenTogetherRoomId = null,
  onLeaveListenTogether,
  sleepTimerActive = false,
  volume = 100,
  onChangeVolume,
  children,
  ...rest
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 320, h: 384 });

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setSize({ w: el.clientWidth, h: el.clientHeight });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="w-full h-full">
      <WatchMetricsProvider width={size.w} height={size.h} round={round}>
        <WatchShellInner
          accentColor={accentColor}
          listenTogetherActive={listenTogetherActive}
          listenTogetherRoomId={listenTogetherRoomId}
          onLeaveListenTogether={onLeaveListenTogether}
          sleepTimerActive={sleepTimerActive}
          volume={volume}
          onChangeVolume={onChangeVolume}
          {...rest}
        >
          {children}
        </WatchShellInner>
      </WatchMetricsProvider>
    </div>
  );
};
