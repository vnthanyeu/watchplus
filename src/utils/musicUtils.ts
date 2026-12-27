import { SavedTrack, WatchPreset, WaveTheme } from '../types/music';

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

export async function dbClearTracks(): Promise<void> {
  const db = await openTrackDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tracks', 'readwrite');
    tx.objectStore('tracks').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
