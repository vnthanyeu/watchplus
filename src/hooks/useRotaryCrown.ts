import { useCallback, useEffect, useRef, useState } from 'react';
import { WatchTab } from '../types/music';

export interface RotaryScrollIndicator {
  visible: boolean;
  ratio: number; // 0..1 scroll progress
  thumbFrac: number; // 0.14..0.68 thumb proportion
}

interface UseRotaryCrownOptions {
  containerRef: React.RefObject<HTMLElement | null>;
  activeTab: WatchTab;
  round: boolean;
  volume: number;
  onChangeVolume: (nextVol: number) => void;
}

const VOLUME_HIDE_MS = 1350;
const SCROLL_HIDE_MS = 950;
const HAPTIC_THROTTLE_MS = 58;
const DETENT_STEP_VOL = 4; // 4% volume per crown detent
const DETENT_STEP_PX = 48; // 48px list scroll per crown detent

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    el.isContentEditable
  );
}

function isVisibleElement(el: HTMLElement): boolean {
  if (el.clientHeight <= 0 || el.clientWidth <= 0) return false;
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

/**
 * Find the topmost visible scrollable container (`.watch-scroll`) inside the watch shell.
 * If a modal overlay (`.glass-backdrop`) is open, strictly confine search to that topmost
 * modal so rotating the crown never scrolls the page behind the popup.
 */
function findActiveScrollable(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null;

  let searchRoot: HTMLElement = root;
  const backdrops = root.querySelectorAll<HTMLElement>(
    '.glass-backdrop, [data-rotary-modal="true"]',
  );
  for (let i = backdrops.length - 1; i >= 0; i--) {
    if (isVisibleElement(backdrops[i])) {
      searchRoot = backdrops[i];
      break;
    }
  }

  const list = searchRoot.querySelectorAll<HTMLElement>('.watch-scroll');
  for (let i = list.length - 1; i >= 0; i--) {
    const el = list[i];
    if (!isVisibleElement(el)) continue;
    if (el.scrollHeight > el.clientHeight + 2) {
      return el;
    }
  }

  // If a modal is open and doesn't overflow, return null instead of scrolling background
  if (searchRoot !== root) return null;
  return null;
}

function hasOpenModal(root: HTMLElement | null): boolean {
  if (!root) return false;
  const backdrops = root.querySelectorAll<HTMLElement>(
    '.glass-backdrop, [data-rotary-modal="true"]',
  );
  for (let i = backdrops.length - 1; i >= 0; i--) {
    if (isVisibleElement(backdrops[i])) return true;
  }
  return false;
}

function triggerDetentHaptic(lastAtRef: React.MutableRefObject<number>) {
  const now = Date.now();
  if (now - lastAtRef.current < HAPTIC_THROTTLE_MS) return;
  lastAtRef.current = now;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(7);
    }
  } catch {
    // ignore unsupported vibration API
  }
}

export interface WatchRotaryDetail {
  delta: number; // clockwise / down (+) or counter-clockwise / up (-)
  volDelta?: number; // explicit volume delta if different from scroll direction
  scrollDelta?: number; // explicit list scroll delta (+ = down, - = up)
  source?: 'native' | 'crown' | 'bezel';
  mode?: 'auto' | 'volume' | 'scroll';
}

export function useRotaryCrown({
  containerRef,
  activeTab,
  round,
  volume,
  onChangeVolume,
}: UseRotaryCrownOptions) {
  const [volumeHudVisible, setVolumeHudVisible] = useState(false);
  const [volumeHudValue, setVolumeHudValue] = useState(volume);
  const [scrollHud, setScrollHud] = useState<RotaryScrollIndicator>({
    visible: false,
    ratio: 0,
    thumbFrac: 0.25,
  });

  const volumeRef = useRef(volume);
  const activeTabRef = useRef(activeTab);
  const roundRef = useRef(round);
  const onChangeVolumeRef = useRef(onChangeVolume);
  const volTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHapticRef = useRef(0);
  const bezelAngleAccRef = useRef(0);

  // Touch circular bezel tracking
  const bezelRef = useRef<{
    active: boolean;
    committed: boolean;
    lastAngle: number;
    startX: number;
    startY: number;
    cx: number;
    cy: number;
  } | null>(null);

  volumeRef.current = volume;
  activeTabRef.current = activeTab;
  roundRef.current = round;
  onChangeVolumeRef.current = onChangeVolume;

  const showVolumeHud = useCallback((nextVol: number) => {
    setVolumeHudValue(nextVol);
    setVolumeHudVisible(true);
    if (volTimerRef.current) clearTimeout(volTimerRef.current);
    volTimerRef.current = setTimeout(() => setVolumeHudVisible(false), VOLUME_HIDE_MS);
  }, []);

  const showScrollHud = useCallback((el: HTMLElement) => {
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const ratio = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
    const thumbFrac = Math.max(
      0.14,
      Math.min(0.68, el.clientHeight / Math.max(1, el.scrollHeight)),
    );
    setScrollHud({ visible: true, ratio, thumbFrac });
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      setScrollHud((prev) => ({ ...prev, visible: false }));
    }, SCROLL_HIDE_MS);
  }, []);

  const applyRotaryDelta = useCallback(
    (
      steps: number,
      preferMode: 'auto' | 'volume' | 'scroll' = 'auto',
      explicitVolSteps?: number,
      explicitScrollSteps?: number,
    ) => {
      const volSteps = explicitVolSteps ?? steps;
      const scrollSteps = explicitScrollSteps ?? steps;
      if (
        !Number.isFinite(volSteps) &&
        !Number.isFinite(scrollSteps)
      ) {
        return;
      }

      const root = containerRef.current;
      const modalOpen = hasOpenModal(root);
      const scrollable = preferMode === 'volume' ? null : findActiveScrollable(root);
      const isPlayerIdle =
        activeTabRef.current === 'player' && !scrollable && !modalOpen;

      if (preferMode === 'volume' || (preferMode === 'auto' && isPlayerIdle)) {
        if (!Number.isFinite(volSteps) || Math.abs(volSteps) < 0.01) return;
        const deltaVol = Math.round(volSteps * DETENT_STEP_VOL);
        const stepVol = deltaVol !== 0 ? deltaVol : volSteps > 0 ? 1 : -1;
        const nextVol = Math.max(0, Math.min(100, volumeRef.current + stepVol));
        volumeRef.current = nextVol;
        onChangeVolumeRef.current(nextVol);
        showVolumeHud(nextVol);
        triggerDetentHaptic(lastHapticRef);
        return;
      }

      if (scrollable) {
        if (!Number.isFinite(scrollSteps) || Math.abs(scrollSteps) < 0.01) return;
        const px = scrollSteps * DETENT_STEP_PX;
        scrollable.scrollTop = Math.max(
          0,
          Math.min(
            scrollable.scrollHeight - scrollable.clientHeight,
            scrollable.scrollTop + px,
          ),
        );
        showScrollHud(scrollable);
        triggerDetentHaptic(lastHapticRef);
        return;
      }

      // If a modal is open and non-scrollable, don't hijack volume behind it
      if (modalOpen) return;

      // Fallback when current tab has no overflow to scroll: adjust volume smoothly
      if (!Number.isFinite(volSteps) || Math.abs(volSteps) < 0.01) return;
      const deltaVol = Math.round(volSteps * DETENT_STEP_VOL);
      const stepVol = deltaVol !== 0 ? deltaVol : volSteps > 0 ? 1 : -1;
      const nextVol = Math.max(0, Math.min(100, volumeRef.current + stepVol));
      volumeRef.current = nextVol;
      onChangeVolumeRef.current(nextVol);
      showVolumeHud(nextVol);
      triggerDetentHaptic(lastHapticRef);
    },
    [containerRef, showScrollHud, showVolumeHud],
  );

  useEffect(() => {
    setVolumeHudValue(volume);
  }, [volume]);

  useEffect(() => {
    return () => {
      if (volTimerRef.current) clearTimeout(volTimerRef.current);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  // 1. Native Wear OS / Android bridge (`watch-rotary`) + 2. Wheel + 3. Hardware keys
  useEffect(() => {
    const el = containerRef.current;

    const onCustomRotary = (ev: Event) => {
      const detail = (ev as CustomEvent<WatchRotaryDetail>).detail;
      if (!detail || !Number.isFinite(detail.delta)) return;
      applyRotaryDelta(
        detail.delta,
        detail.mode ?? 'auto',
        detail.volDelta,
        detail.scrollDelta,
      );
    };

    const onWheel = (ev: WheelEvent) => {
      if (!el || !el.contains(ev.target as Node)) return;
      const rawDelta =
        Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
      if (rawDelta === 0) return;

      const normSteps =
        ev.deltaMode === 1
          ? rawDelta / 3
          : ev.deltaMode === 2
            ? rawDelta
            : rawDelta / 60;
      const clampedSteps = Math.max(-3, Math.min(3, normSteps));

      const modalOpen = hasOpenModal(el);
      const scrollable = findActiveScrollable(el);

      if (activeTabRef.current === 'player' && !scrollable && !modalOpen) {
        // Mouse wheel UP (negative deltaY) raises volume naturally
        ev.preventDefault();
        applyRotaryDelta(-clampedSteps, 'volume');
        return;
      }

      if (scrollable) {
        if (!scrollable.contains(ev.target as Node)) {
          // Hovering over header/dock/margins: scroll the active list manually
          ev.preventDefault();
          applyRotaryDelta(clampedSteps, 'scroll');
        } else {
          // Directly over the list: let browser scroll natively and show the bezel arc
          requestAnimationFrame(() => showScrollHud(scrollable));
        }
      }
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (isEditableElement(ev.target)) return;
      const key = ev.key;
      if (key === 'AudioVolumeUp' || key === 'VolumeUp' || key === 'XF86AudioRaiseVolume') {
        applyRotaryDelta(1, 'volume');
      } else if (key === 'AudioVolumeDown' || key === 'VolumeDown' || key === 'XF86AudioLowerVolume') {
        applyRotaryDelta(-1, 'volume');
      } else if (key === 'ArrowUp' || key === 'PageUp') {
        const scrollable = findActiveScrollable(containerRef.current);
        if (activeTabRef.current === 'player' && !scrollable && !hasOpenModal(containerRef.current)) {
          ev.preventDefault();
          applyRotaryDelta(1, 'volume');
        } else if (scrollable) {
          ev.preventDefault();
          applyRotaryDelta(-1, 'scroll');
        }
      } else if (key === 'ArrowDown' || key === 'PageDown') {
        const scrollable = findActiveScrollable(containerRef.current);
        if (activeTabRef.current === 'player' && !scrollable && !hasOpenModal(containerRef.current)) {
          ev.preventDefault();
          applyRotaryDelta(-1, 'volume');
        } else if (scrollable) {
          ev.preventDefault();
          applyRotaryDelta(1, 'scroll');
        }
      }
    };

    window.addEventListener('watch-rotary', onCustomRotary);
    window.addEventListener('keydown', onKeyDown);
    if (el) {
      el.addEventListener('wheel', onWheel, { passive: false });
    }
    return () => {
      window.removeEventListener('watch-rotary', onCustomRotary);
      window.removeEventListener('keydown', onKeyDown);
      if (el) {
        el.removeEventListener('wheel', onWheel);
      }
    };
  }, [applyRotaryDelta, containerRef, showScrollHud]);

  // 4. Touch Bezel Ring gesture (works on every touchscreen watch without fighting native list scroll)
  const onBezelTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (e.touches.length !== 1) {
        bezelRef.current = null;
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, input, textarea, select, [role="slider"], [data-no-bezel="true"]',
        )
      ) {
        bezelRef.current = null;
        return;
      }

      // On rectangular watches, don't hijack vertical touch-scrolling inside scrollable lists
      if (!roundRef.current && target?.closest('.watch-scroll')) {
        bezelRef.current = null;
        return;
      }

      const root = containerRef.current;
      if (!root) return;
      const rect = root.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const t = e.touches[0];
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = t.clientX - cx;
      const dy = t.clientY - cy;

      let isEdge = false;
      if (roundRef.current) {
        const radius = Math.min(rect.width, rect.height) / 2;
        const dist = Math.hypot(dx, dy);
        isEdge = dist >= radius * 0.74;
      } else {
        const relX = (t.clientX - rect.left) / rect.width;
        const relY = (t.clientY - rect.top) / rect.height;
        isEdge = relX <= 0.14 || relX >= 0.86 || relY <= 0.14 || relY >= 0.86;
      }

      if (!isEdge) {
        bezelRef.current = null;
        return;
      }

      bezelAngleAccRef.current = 0;
      bezelRef.current = {
        active: true,
        committed: false,
        lastAngle: Math.atan2(dy, dx),
        startX: t.clientX,
        startY: t.clientY,
        cx,
        cy,
      };
    },
    [containerRef],
  );

  const onBezelTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>): boolean => {
      const state = bezelRef.current;
      if (!state || !state.active || e.touches.length !== 1) return false;
      const t = e.touches[0];
      const dx = t.clientX - state.cx;
      const dy = t.clientY - state.cy;
      const angle = Math.atan2(dy, dx);

      let dAngle = angle - state.lastAngle;
      if (dAngle > Math.PI) dAngle -= Math.PI * 2;
      if (dAngle < -Math.PI) dAngle += Math.PI * 2;
      state.lastAngle = angle;

      if (!state.committed) {
        const totalMove = Math.hypot(t.clientX - state.startX, t.clientY - state.startY);
        if (totalMove < 10) return false;

        const radialLen = Math.max(1, Math.hypot(dx, dy));
        const tx = -dy / radialLen;
        const ty = dx / radialLen;
        const mvX = t.clientX - state.startX;
        const mvY = t.clientY - state.startY;
        const tangentialDot = Math.abs((mvX * tx + mvY * ty) / Math.max(1, totalMove));

        if (tangentialDot < 0.65) {
          state.active = false;
          return false;
        }
        state.committed = true;
      }

      bezelAngleAccRef.current += dAngle;
      const STEP_RAD = 0.14; // ~8° per detent tick
      if (Math.abs(bezelAngleAccRef.current) >= STEP_RAD) {
        const steps = Math.trunc(bezelAngleAccRef.current / STEP_RAD);
        bezelAngleAccRef.current -= steps * STEP_RAD;
        // Clockwise arc = +volume on player, scroll down on lists
        applyRotaryDelta(steps, 'auto');
      }
      return true;
    },
    [applyRotaryDelta],
  );

  const onBezelTouchEnd = useCallback((): boolean => {
    const wasCommitted = Boolean(bezelRef.current?.committed);
    bezelRef.current = null;
    bezelAngleAccRef.current = 0;
    return wasCommitted;
  }, []);

  return {
    volumeHudVisible,
    volumeHudValue,
    scrollHud,
    onBezelTouchStart,
    onBezelTouchMove,
    onBezelTouchEnd,
  };
}
