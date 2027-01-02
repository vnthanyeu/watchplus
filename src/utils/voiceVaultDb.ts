export type VoiceTagId = 'idea' | 'note' | 'melody' | 'urgent';

export interface VoiceTagMeta {
  id: VoiceTagId;
  label: string;
  color: string;
  bg: string;
}

export const VOICE_TAGS: VoiceTagMeta[] = [
  { id: 'idea', label: 'Ý tưởng', color: '#38bdf8', bg: 'rgba(56,189,248,0.18)' },
  { id: 'melody', label: 'Giai điệu', color: '#a855f7', bg: 'rgba(168,85,247,0.2)' },
  { id: 'note', label: 'Ghi chú', color: '#00f5d4', bg: 'rgba(0,245,212,0.18)' },
  { id: 'urgent', label: 'Quan trọng', color: '#fb7185', bg: 'rgba(251,113,133,0.2)' },
];

export interface VoiceMemoRecord {
  id: string;
  title: string;
  tag: VoiceTagId;
  createdAt: number;
  durationSec: number;
  mimeType: string;
  peaks: number[];
  blob: Blob;
}

const DB_NAME = 'chai65-voice-vault-v1';
const DB_VERSION = 1;
const STORE_NAME = 'memos';

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unsupported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Open IndexedDB failed'));
  });
}

export async function listVoiceMemos(): Promise<VoiceMemoRecord[]> {
  const db = await openVaultDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const rows = (req.result || []) as VoiceMemoRecord[];
      rows.sort((a, b) => b.createdAt - a.createdAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error || new Error('Read memos failed'));
  });
}

export async function saveVoiceMemo(memo: VoiceMemoRecord): Promise<void> {
  const db = await openVaultDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(memo);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Save memo failed'));
  });
}

export async function deleteVoiceMemo(id: string): Promise<void> {
  const db = await openVaultDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Delete memo failed'));
  });
}

export async function renameVoiceMemo(id: string, nextTitle: string): Promise<void> {
  const db = await openVaultDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const row = getReq.result as VoiceMemoRecord | undefined;
      if (!row) {
        resolve();
        return;
      }
      store.put({ ...row, title: nextTitle });
    };
    getReq.onerror = () => reject(getReq.error || new Error('Lookup memo failed'));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Rename memo failed'));
  });
}
