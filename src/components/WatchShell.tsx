import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Disc3,
  ListMusic,
  MessageCircle,
  SlidersHorizontal,
} from 'lucide-react';
import {
  WatchMetricsProvider,
  useWatchMetrics,
} from '../context/WatchMetricsContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { WatchTab } from '../types/music';

interface WatchShellProps {
  activeTab: WatchTab;
  onChangeTab: (tab: WatchTab) => void;
  offlineMode: boolean;
  chatUnread: number;
  round: boolean;
  toast: string | null;
  children: React.ReactNode;
}

const TAB_ORDER: WatchTab[] = ['player', 'playlist', 'chat', 'menu'];

const WatchShellInner: React.FC<{
  activeTab: WatchTab;
  onChangeTab: (tab: WatchTab) => void;
  offlineMode: boolean;
  chatUnread: number;
  toast: string | null;
  children: React.ReactNode;
}> = ({ activeTab, onChangeTab, offlineMode, chatUnread, toast, children }) => {
  const m = useWatchMetrics();
  const isOnline = useOnlineStatus();
  const [clockText, setClockText] = useState('');
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(
    null,
  );
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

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
    const target = e.target as HTMLElement;
    if (target.closest('[data-no-swipe="true"]')) {
      swipeStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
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

  const headerPadTop = m.round ? 12 : m.tier === 'micro' ? 4 : m.tier === 'large' ? 10 : 7;
  const dockPadBottom = m.round ? 12 : m.tier === 'micro' ? 2 : 6;

  return (
    <div
      className="relative flex flex-col w-full h-full bg-black text-white overflow-hidden select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Watch OLED Status Bar */}
      <header
        className={`flex items-center shrink-0 ${
          m.round ? 'justify-center gap-2' : 'justify-between'
        }`}
        style={{
          paddingTop: headerPadTop,
          paddingBottom: m.tier === 'micro' ? 2 : 4,
          paddingLeft: m.round ? 40 : m.padX,
          paddingRight: m.round ? 40 : m.padX,
        }}
      >
        {m.showHeaderBrand && (
          <span
            className="font-bold tracking-tight text-white/90 whitespace-nowrap truncate"
            style={{ fontSize: m.tier === 'micro' ? 10 : m.tier === 'large' ? 13 : 11 }}
          >
            1chai65
            <span className="text-zinc-500 font-normal mx-1">·</span>
            <span
              className="text-zinc-400 font-medium"
              style={{ fontSize: m.tier === 'micro' ? 9 : m.tier === 'large' ? 11.5 : 10 }}
            >
              {offlineMode ? 'Offline' : 'Online'}
            </span>
          </span>
        )}

        <div
          className="flex items-center gap-1.5 font-mono-num font-semibold text-zinc-200 shrink-0"
          style={{ fontSize: m.tier === 'micro' ? 10 : m.tier === 'large' ? 12.5 : 11 }}
        >
          <span>{clockText}</span>
          {battery && (
            <span className="inline-flex items-center gap-0.5 text-zinc-400" style={{ fontSize: m.tier === 'micro' ? 9 : 10 }}>
              {battery.charging && (
                <BatteryCharging className="w-3 h-3 text-emerald-400" />
              )}
              <span>{battery.level}%</span>
            </span>
          )}
        </div>
      </header>

      {/* Active Watch Screen Content */}
      <main className="flex-1 min-h-0 overflow-hidden">{children}</main>

      {/* Offline Mode Indicator (only visible when disconnected) */}
      {!isOnline && !toast && (
        <div
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-40 px-2.5 py-1 rounded-full bg-amber-500/90 text-black font-semibold flex items-center gap-1.5 shadow-md whitespace-nowrap"
          style={{
            bottom: m.dockHeight + dockPadBottom + 6,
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
          className="pointer-events-none absolute left-1/2 z-50 max-w-[88%] px-3 py-1.5 rounded-xl bg-zinc-900/95 border border-[#ff2e88]/70 text-white font-medium text-center shadow-lg animate-toast-pop truncate"
          style={{
            bottom: m.dockHeight + dockPadBottom + 8,
            fontSize: m.tier === 'micro' ? 10 : 11,
          }}
        >
          {toast}
        </div>
      )}

      {/* Auto-scaled Bottom Watch Dock */}
      <nav
        aria-label="Điều hướng đồng hồ"
        className="grid grid-cols-4 items-center shrink-0 glass-dock"
        style={{
          paddingLeft: m.round ? Math.max(36, Math.round(m.width * 0.11)) : m.tier === 'micro' ? 4 : 8,
          paddingRight: m.round ? Math.max(36, Math.round(m.width * 0.11)) : m.tier === 'micro' ? 4 : 8,
          paddingTop: m.tier === 'micro' ? 3 : 5,
          paddingBottom: m.round
            ? dockPadBottom
            : `max(${dockPadBottom}px, env(safe-area-inset-bottom))`,
        }}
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
              className={`relative flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer gap-0.5 ${
                isActive ? 'text-[#ff2e88]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              style={{ height: m.dockHeight - 6 }}
            >
              <span className="relative">
                <Icon
                  style={{ width: m.dockIcon, height: m.dockIcon }}
                />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center font-mono-num">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                ) : null}
              </span>
              {m.showDockLabels && (
                <span
                  className="font-semibold leading-none whitespace-nowrap"
                  style={{ fontSize: m.tier === 'large' ? 11 : 10 }}
                >
                  {item.label}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export const WatchShell: React.FC<WatchShellProps> = ({
  round,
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
        <WatchShellInner {...rest}>{children}</WatchShellInner>
      </WatchMetricsProvider>
    </div>
  );
};
