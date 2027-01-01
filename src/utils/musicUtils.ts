import { AccentColor, BgEffect, SavedTrack, WatchPreset, WaveTheme } from '../types/music';

export const SOUNDCLOUD_EMBED_URL =
  'https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2F1chai65%2Fsets%2Ftet-nhac%3Fsi%3Da85e5ae706b94eb8a31b3eda83d87038%26utm_source%3Dclipboard%26utm_medium%3Dtext%26utm_campaign%3Dsocial_sharing&auto_play=false&hide_related=true&show_comments=false&show_user=false&show_reposts=false&visual=false';

export const SOCIAL_LINKS = {
  facebook: 'https://web.facebook.com/qtksnb',
  tiktok: 'https://www.tiktok.com/@1chai65',
  zalo: 'https://zalo.me/0987196074',
} as const;

export const WATCH_PRESETS: WatchPreset[] = [
  {
    id: 'micro-18',
    label: '1.8" Siêu gọn',
    spec: '240 × 280 px',
    width: 240,
    height: 280,
    radius: 34,
    round: false,
  },
  {
    id: 'rect-25',
    label: '2.5" Chữ nhật',
    spec: '320 × 384 px',
    width: 320,
    height: 384,
    radius: 44,
    round: false,
  },
  {
    id: 'round-25',
    label: '2.5" Mặt tròn',
    spec: '360 × 360 px',
    width: 360,
    height: 360,
    radius: 180,
    round: true,
  },
  {
    id: 'large-35',
    label: '3.5" Cỡ lớn',
    spec: '410 × 500 px',
    width: 410,
    height: 500,
    radius: 46,
    round: false,
  },
];

export const WAVE_THEMES: { id: WaveTheme; label: string; color: string }[] = [
  { id: 'pink', label: 'Hồng Neon', color: '#ff2e88' },
  { id: 'cyan', label: 'Xanh Cyan', color: '#00f5d4' },
  {
    id: 'rainbow',
    label: 'Cầu vồng',
    color: 'conic-gradient(#ff2e88, #facc15, #00f5d4, #a855f7, #ff2e88)',
  },
  { id: 'white', label: 'Trắng sáng', color: '#ffffff' },
];

export interface AccentThemeConfig {
  id: AccentColor;
  label: string;
  shortLabel: string;
  hex: string;
  glow: string;
  softBg: string;
  stroke2: string;
  contrastText: string;
  progressGradient: string;
  discCenter: string;
}

export const ACCENT_THEMES: Record<AccentColor, AccentThemeConfig> = {
  pink: {
    id: 'pink',
    label: 'Hồng Neon',
    shortLabel: 'Hồng',
    hex: '#ff2e88',
    glow: 'rgba(255, 46, 136, 0.58)',
    softBg: 'rgba(255, 46, 136, 0.18)',
    stroke2: 'rgba(244, 114, 182, 0.55)',
    contrastText: '#ffffff',
    progressGradient: 'linear-gradient(90deg, #ff2e88, #f472b6, #00f5d4)',
    discCenter: 'radial-gradient(circle, #38bdf8 0%, #0284c7 62%, #0f172a 100%)',
  },
  cyan: {
    id: 'cyan',
    label: 'Xanh Ngọc',
    shortLabel: 'Ngọc',
    hex: '#00f5d4',
    glow: 'rgba(0, 245, 212, 0.52)',
    softBg: 'rgba(0, 245, 212, 0.16)',
    stroke2: 'rgba(56, 189, 248, 0.55)',
    contrastText: '#000000',
    progressGradient: 'linear-gradient(90deg, #00f5d4, #38bdf8)',
    discCenter: 'radial-gradient(circle, #67e8f9 0%, #0891b2 65%, #0f172a 100%)',
  },
  amber: {
    id: 'amber',
    label: 'Cam Vàng',
    shortLabel: 'Cam',
    hex: '#ff9f1c',
    glow: 'rgba(255, 159, 28, 0.55)',
    softBg: 'rgba(255, 159, 28, 0.18)',
    stroke2: 'rgba(253, 224, 71, 0.52)',
    contrastText: '#000000',
    progressGradient: 'linear-gradient(90deg, #f97316, #facc15)',
    discCenter: 'radial-gradient(circle, #fde047 0%, #ea580c 65%, #1c1917 100%)',
  },
  purple: {
    id: 'purple',
    label: 'Tím',
    shortLabel: 'Tím',
    hex: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.58)',
    softBg: 'rgba(168, 85, 247, 0.2)',
    stroke2: 'rgba(232, 121, 249, 0.55)',
    contrastText: '#ffffff',
    progressGradient: 'linear-gradient(90deg, #a855f7, #ec4899)',
    discCenter: 'radial-gradient(circle, #d8b4fe 0%, #7e22ce 65%, #0f172a 100%)',
  },
};

export const ACCENT_LIST: AccentThemeConfig[] = [
  ACCENT_THEMES.pink,
  ACCENT_THEMES.cyan,
  ACCENT_THEMES.amber,
  ACCENT_THEMES.purple,
];

export const BG_EFFECT_OPTIONS: { id: BgEffect; label: string }[] = [
  { id: 'off', label: 'Tắt' },
  { id: 'rain', label: 'Mưa rơi' },
  { id: 'fireflies', label: 'Đom đóm' },
  { id: 'aurora', label: 'Cực quang' },
  { id: 'butterflies', label: 'Bướm bay' },
];

export const THUMB_GRADIENTS = [
  'linear-gradient(135deg,#ff2e88,#7928ca)',
  'linear-gradient(135deg,#00f5d4,#0284c7)',
  'linear-gradient(135deg,#f59e0b,#ef4444)',
  'linear-gradient(135deg,#8b5cf6,#ec4899)',
  'linear-gradient(135deg,#10b981,#3b82f6)',
];

export function cleanSongTitle(rawTitle: string): string {
  if (!rawTitle) return '';
  const cleaned = rawTitle
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/#\S+/g, '')
    .split('//')[0]
    .split('|')[0]
    .replace(/\[\s*.*?remix.*?\s*\]/gi, '')
    .replace(/\(\s*full\s*hd\s*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || rawTitle).toUpperCase();
}

export function formatMs(ms?: number): string {
  if (!ms || Number.isNaN(ms)) return '--:--';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatClockMs(ms?: number): string {
  if (ms === undefined || ms === null || Number.isNaN(ms)) return '00:00';
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function openTrackDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('chai65-player', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('tracks', { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function dbGetAllTracks(): Promise<SavedTrack[]> {
  const db = await openTrackDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('tracks', 'readonly').objectStore('tracks').getAll();
    req.onsuccess = () => resolve((req.result as SavedTrack[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function dbAddTracks(items: { name: string; blob: Blob }[]): Promise<void> {
  const db = await openTrackDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readwrite');
    const store = tx.objectStore('tracks');
    items.forEach((item) => store.add(item));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbDeleteTrack(id: number | string): Promise<void> {
  const db = await openTrackDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readwrite');
    tx.objectStore('tracks').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbClearTracks(): Promise<void> {
  const db = await openTrackDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readwrite');
    tx.objectStore('tracks').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
