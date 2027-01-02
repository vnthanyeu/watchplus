export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface LyricsCandidate {
  id: number;
  trackName: string;
  artistName: string;
  durationSec: number;
  hasSynced: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  score: number;
}

export interface LyricsResult {
  status: 'ok' | 'plain' | 'not_found' | 'error' | 'is_mix';
  lines: LyricLine[];
  plainText?: string;
  trackName?: string;
  artistName?: string;
  source?: 'lrclib' | 'custom';
}

const OLD_LYRICS_CACHE_KEY = 'chai65-lyrics-cache-v1';
const LYRICS_CACHE_KEY = 'chai65-lyrics-cache-v2';
const CUSTOM_LRC_KEY = 'chai65-custom-lrc-v1';
const MAX_CACHE_ITEMS = 40;

/** Upgrade SoundCloud artwork thumbnail URL (-large 100x100) to crisp 500x500. */
export function upgradeSoundCloudArt(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed
      .replace(/^http:\/\//i, 'https://')
      .replace(/-(large|t67x67|badge|small|tiny|mini)(\.[a-z]+)(\?.*)?$/i, '-t500x500$2$3');
  }
  return undefined;
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function readUint24(view: DataView, offset: number): number {
  return (
    (view.getUint8(offset) << 16) |
    (view.getUint8(offset + 1) << 8) |
    view.getUint8(offset + 2)
  );
}

function findNullTerminator(bytes: Uint8Array, start: number, end: number, isTwoByte: boolean): number {
  if (isTwoByte) {
    for (let i = start; i + 1 < end; i += 2) {
      if (bytes[i] === 0 && bytes[i + 1] === 0) return i + 2;
    }
    return -1;
  }
  for (let i = start; i < end; i++) {
    if (bytes[i] === 0) return i + 1;
  }
  return -1;
}

/**
 * Pure-TS ID3v2 embedded cover art extractor (APIC for v2.3/v2.4, PIC for v2.2).
 * Reads only the tag header portion of an offline MP3 blob for fast, low-RAM watch performance.
 */
export async function extractId3CoverUrl(blob: Blob): Promise<string | null> {
  try {
    const headerBuf = await blob.slice(0, 10).arrayBuffer();
    if (headerBuf.byteLength < 10) return null;
    const hView = new DataView(headerBuf);
    if (
      hView.getUint8(0) !== 0x49 || // I
      hView.getUint8(1) !== 0x44 || // D
      hView.getUint8(2) !== 0x33 // 3
    ) {
      return null;
    }
    const version = hView.getUint8(3);
    if (version < 2 || version > 4) return null;
    const tagSize = readSynchsafeInt(hView, 6);
    const readEnd = Math.min(blob.size, 10 + Math.min(tagSize, 2_500_000));
    const buf = await blob.slice(0, readEnd).arrayBuffer();
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);
    const flags = view.getUint8(5);

    let offset = 10;
    if ((flags & 0x40) !== 0 && version >= 3 && offset + 4 <= buf.byteLength) {
      const extSize =
        version === 4 ? readSynchsafeInt(view, offset) : view.getUint32(offset);
      offset += version === 4 ? extSize : extSize + 4;
    }

    const limit = buf.byteLength;
    while (offset + (version === 2 ? 6 : 10) < limit) {
      let frameId = '';
      let frameSize = 0;
      let frameHeaderLen = 10;

      if (version === 2) {
        frameId = String.fromCharCode(
          bytes[offset],
          bytes[offset + 1],
          bytes[offset + 2],
        );
        frameSize = readUint24(view, offset + 3);
        frameHeaderLen = 6;
      } else {
        frameId = String.fromCharCode(
          bytes[offset],
          bytes[offset + 1],
          bytes[offset + 2],
          bytes[offset + 3],
        );
        frameSize =
          version === 4
            ? readSynchsafeInt(view, offset + 4)
            : view.getUint32(offset + 4);
        frameHeaderLen = 10;
      }

      if (!/^[A-Z0-9]{3,4}$/.test(frameId) || frameSize <= 0) break;
      const payloadStart = offset + frameHeaderLen;
      const payloadEnd = Math.min(limit, payloadStart + frameSize);

      if (frameId === 'APIC' || frameId === 'PIC') {
        const encoding = bytes[payloadStart];
        const isTwoByte = encoding === 1 || encoding === 2;
        let mime = 'image/jpeg';
        let cursor = payloadStart + 1;

        if (frameId === 'PIC') {
          const fmt = String.fromCharCode(
            bytes[cursor] || 0,
            bytes[cursor + 1] || 0,
            bytes[cursor + 2] || 0,
          ).toUpperCase();
          mime = fmt === 'PNG' ? 'image/png' : 'image/jpeg';
          cursor += 3;
        } else {
          const mimeEnd = findNullTerminator(bytes, cursor, payloadEnd, false);
          if (mimeEnd === -1) return null;
          let rawMime = '';
          for (let i = cursor; i < mimeEnd - 1; i++) {
            rawMime += String.fromCharCode(bytes[i]);
          }
          if (rawMime.includes('png')) mime = 'image/png';
          else if (rawMime.includes('webp')) mime = 'image/webp';
          else if (rawMime.includes('gif')) mime = 'image/gif';
          else mime = 'image/jpeg';
          cursor = mimeEnd;
        }

        cursor += 1; // picture type byte
        const imgStart = findNullTerminator(bytes, cursor, payloadEnd, isTwoByte);
        if (imgStart === -1 || imgStart >= payloadEnd) return null;

        const imgBytes = bytes.slice(imgStart, payloadEnd);
        if (imgBytes.byteLength < 64) return null;
        return URL.createObjectURL(new Blob([imgBytes], { type: mime }));
      }

      offset = payloadEnd;
    }
  } catch {
    return null;
  }
  return null;
}

/** Parse standard LRC format into sorted millisecond-timed lines. */
export function parseLrc(raw: string): LyricLine[] {
  if (!raw || typeof raw !== 'string') return [];
  const timeTagRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const result: LyricLine[] = [];

  raw.split(/\r?\n/).forEach((line) => {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    timeTagRe.lastIndex = 0;
    while ((match = timeTagRe.exec(line)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] ?? '0';
      const ms =
        fracRaw.length === 1
          ? Number(fracRaw) * 100
          : fracRaw.length === 2
            ? Number(fracRaw) * 10
            : Number(fracRaw.slice(0, 3));
      if (Number.isFinite(mins) && Number.isFinite(secs) && Number.isFinite(ms)) {
        timestamps.push(mins * 60_000 + secs * 1000 + ms);
      }
    }
    if (!timestamps.length) return;
    const text = line.replace(timeTagRe, '').trim();
    if (!text) return;
    timestamps.forEach((timeMs) => result.push({ timeMs, text }));
  });

  return result.sort((a, b) => a.timeMs - b.timeMs);
}

/** Normalize Vietnamese diacritics and punctuation for accurate title comparison. */
export function normalizeText(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyMixOrNonstop(fullTitle: string, durationMs?: number): boolean {
  if (durationMs && durationMs > 10 * 60_000) return true;
  const norm = normalizeText(fullTitle);
  return /\b(nonstop|lien khuc|megamix|mixtape|mashup|lk |playlist|dj set|tuyen tap|nhac tet|nhac xuan mix)\b/.test(
    norm,
  );
}

const NOISE_WORDS_RE =
  /\b(?:official\s*(?:music\s*)?video|official\s*audio|lyrics?\s*video|lyric|vietsub|karaoke|full\s*hd|hd|4k|vina(?:house)?|tik\s*tok|tiktok|remix|reverb|slowed|sped\s*up|bass\s*boosted|cover|live|audio|video|mv|mix|edit|ver(?:sion)?|hot|trend|nhac\s*tre|nhac\s*tet|nhac\s*chill|prod\.?\s*by\s*\S+|master|demo|mp3|flac)\b/gi;

/** Clean noisy SoundCloud/filename tags to get accurate song title & optional artist. */
export function extractLyricsQuery(
  fullTitle: string,
  artist?: string,
): { title: string; artistFromTitle: string; cleanArtist: string } {
  let clean = (fullTitle || '')
    .replace(/\.[^/.]+$/, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/#\S+/g, '')
    .split('//')[0]
    .split('|')[0]
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^\d{1,3}\s*[.\-_]\s*/, '') // strip leading track number like "01. "
    .replace(/\s+/g, ' ')
    .trim();

  let artistFromTitle = '';
  let parsedTitle = clean;
  const dashSplit = clean.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    const left = dashSplit[0].trim();
    const right = dashSplit.slice(1).join(' - ').trim();
    if (left.length >= 2 && right.length >= 2) {
      // Strip noise from both sides and assume "Artist - Title" if right looks like a song title
      const leftClean = left.replace(NOISE_WORDS_RE, ' ').replace(/\s+/g, ' ').trim();
      const rightClean = right.replace(NOISE_WORDS_RE, ' ').replace(/\s+/g, ' ').trim();
      if (leftClean && rightClean) {
        artistFromTitle = leftClean;
        parsedTitle = rightClean;
      }
    }
  }

  parsedTitle = parsedTitle
    .replace(NOISE_WORDS_RE, ' ')
    .replace(/\s+(?:ft\.?|feat\.?|x)\s+.+$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Only trust artist string if it does NOT look like a SoundCloud uploader/label
  const rawArtist = (artist || '').trim();
  const isUploaderNoise =
    !rawArtist ||
    /1chai65|soundcloud|nhạc offline|đồng bộ qr|dj\s|remix|official|channel|music|tv|studio|records|media|playlist|audio|mix/i.test(
      rawArtist,
    );
  const cleanArtist = isUploaderNoise ? '' : rawArtist;

  return {
    title: parsedTitle || clean || fullTitle.trim(),
    artistFromTitle,
    cleanArtist,
  };
}

/**
 * Score how well an LRCLIB candidate matches our target song title, artist & duration.
 * Strictly requires title similarity so unrelated songs never sneak through!
 */
function scoreCandidate(
  item: LrcLibItem,
  targetTitle: string,
  targetArtist: string,
  targetDurationSec: number,
): number {
  const normTargetTitle = normalizeText(targetTitle);
  const normItemTitle = normalizeText(item.trackName || '');
  if (!normTargetTitle || !normItemTitle) return 0;

  // Compute token overlap on song title (primary gate)
  const targetTokens = normTargetTitle.split(' ').filter((t) => t.length >= 1);
  const itemTokens = normItemTitle.split(' ').filter((t) => t.length >= 1);
  const itemSet = new Set(itemTokens);
  const targetSet = new Set(targetTokens);

  let matched = 0;
  targetSet.forEach((tok) => {
    if (itemSet.has(tok)) matched += 1;
  });

  const precision = itemSet.size > 0 ? matched / itemSet.size : 0;
  const recall = targetSet.size > 0 ? matched / targetSet.size : 0;
  const exactTitle = normTargetTitle === normItemTitle;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  // Substring bonus only if the shorter string is substantial (>= 4 chars)
  const containsFull =
    normTargetTitle.length >= 4 &&
    normItemTitle.length >= 4 &&
    (normItemTitle.includes(normTargetTitle) || normTargetTitle.includes(normItemTitle));

  // Hard rejection gate: avoid totally wrong songs!
  if (!exactTitle && recall < 0.65 && !(containsFull && Math.min(precision, recall) >= 0.45)) {
    return 0;
  }

  let score = exactTitle ? 100 : Math.round(f1 * 78);
  if (containsFull && !exactTitle) score += 8;

  // Artist bonus / mismatch penalty
  const normTargetArtist = normalizeText(targetArtist);
  const normItemArtist = normalizeText(item.artistName || '');
  if (normTargetArtist && normItemArtist) {
    if (
      normItemArtist.includes(normTargetArtist) ||
      normTargetArtist.includes(normItemArtist)
    ) {
      score += 22;
    } else {
      const aTokens = normTargetArtist.split(' ').filter((t) => t.length >= 2);
      const aHit = aTokens.filter((t) => normItemArtist.includes(t)).length;
      if (aTokens.length > 0 && aHit / aTokens.length >= 0.5) {
        score += 12;
      } else {
        score -= 10;
      }
    }
  }

  // Duration closeness bonus (important for matching synced timing)
  if (targetDurationSec > 0 && typeof item.duration === 'number' && item.duration > 0) {
    const diff = Math.abs(item.duration - targetDurationSec);
    if (diff <= 4) score += 16;
    else if (diff <= 10) score += 10;
    else if (diff <= 20) score += 4;
    else if (diff > 45) score -= 22;
  }

  // Prefer synced lyrics when otherwise close
  if (typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim().length > 0) {
    score += 10;
  }

  return score;
}

function purgeLegacyCache() {
  try {
    if (localStorage.getItem(OLD_LYRICS_CACHE_KEY)) {
      localStorage.removeItem(OLD_LYRICS_CACHE_KEY);
    }
  } catch {
    // ignore
  }
}

function readJsonMap<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeJsonMap<T>(key: string, map: Record<string, T>) {
  try {
    const keys = Object.keys(map);
    if (keys.length > MAX_CACHE_ITEMS) {
      const trimmed: Record<string, T> = {};
      keys.slice(keys.length - MAX_CACHE_ITEMS).forEach((k) => {
        trimmed[k] = map[k];
      });
      localStorage.setItem(key, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getCustomLrc(trackKey: string): string | null {
  const norm = trackKey.trim().toLowerCase();
  if (!norm) return null;
  const map = readJsonMap<string>(CUSTOM_LRC_KEY);
  return map[norm] ?? null;
}

export function saveCustomLrc(trackKey: string, rawLrc: string): LyricsResult {
  const norm = trackKey.trim().toLowerCase();
  const map = readJsonMap<string>(CUSTOM_LRC_KEY);
  map[norm] = rawLrc;
  writeJsonMap(CUSTOM_LRC_KEY, map);
  const parsed = parseLrc(rawLrc);
  if (parsed.length > 0) {
    return { status: 'ok', lines: parsed, source: 'custom' };
  }
  return { status: 'plain', lines: [], plainText: rawLrc.trim(), source: 'custom' };
}

export function savePickedCandidate(trackKey: string, candidate: LyricsCandidate): LyricsResult {
  const raw = candidate.syncedLyrics?.trim() || candidate.plainLyrics?.trim() || '';
  const norm = trackKey.trim().toLowerCase();
  const map = readJsonMap<string>(CUSTOM_LRC_KEY);
  map[norm] = raw;
  writeJsonMap(CUSTOM_LRC_KEY, map);
  if (candidate.syncedLyrics) {
    const lines = parseLrc(candidate.syncedLyrics);
    if (lines.length > 0) {
      return {
        status: 'ok',
        lines,
        trackName: candidate.trackName,
        artistName: candidate.artistName,
        source: 'custom',
      };
    }
  }
  return {
    status: 'plain',
    lines: [],
    plainText: candidate.plainLyrics?.trim() || '',
    trackName: candidate.trackName,
    artistName: candidate.artistName,
    source: 'custom',
  };
}

export function removeCustomLrc(trackKey: string) {
  const norm = trackKey.trim().toLowerCase();
  const map = readJsonMap<string>(CUSTOM_LRC_KEY);
  if (norm in map) {
    delete map[norm];
    writeJsonMap(CUSTOM_LRC_KEY, map);
  }
}

interface LrcLibItem {
  id?: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

/** Manual search returning a ranked list of candidates so the user can pick the exact right song. */
export async function searchLyricsCandidates(
  query: string,
  durationMs?: number,
  signal?: AbortSignal,
): Promise<LyricsCandidate[]> {
  const cleanQ = query.trim();
  if (cleanQ.length < 2) return [];
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(cleanQ)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const items = (await res.json()) as LrcLibItem[];
  if (!Array.isArray(items) || !items.length) return [];

  const targetSec = durationMs && durationMs > 0 ? durationMs / 1000 : 0;
  return items
    .filter(
      (it) =>
        (typeof it.syncedLyrics === 'string' && it.syncedLyrics.trim().length > 0) ||
        (typeof it.plainLyrics === 'string' && it.plainLyrics.trim().length > 0),
    )
    .map((it, idx) => {
      const hasSynced = Boolean(it.syncedLyrics && it.syncedLyrics.trim().length > 0);
      const diff =
        targetSec > 0 && typeof it.duration === 'number' && it.duration > 0
          ? Math.abs(it.duration - targetSec)
          : 999;
      return {
        id: it.id ?? idx,
        trackName: it.trackName || cleanQ,
        artistName: it.artistName || 'Không rõ ca sĩ',
        durationSec: typeof it.duration === 'number' ? Math.round(it.duration) : 0,
        hasSynced,
        syncedLyrics: it.syncedLyrics,
        plainLyrics: it.plainLyrics,
        score: (hasSynced ? 100 : 0) - Math.min(80, diff),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}

/** Fetch real synchronized lyrics from LRCLIB with strict title/artist/duration matching. */
export async function fetchSyncedLyrics(params: {
  trackKey: string;
  fullTitle: string;
  artist?: string;
  durationMs?: number;
  signal?: AbortSignal;
}): Promise<LyricsResult> {
  purgeLegacyCache();
  const { trackKey, fullTitle, artist, durationMs, signal } = params;

  // 1. User-saved custom .lrc or picked match always wins
  const custom = getCustomLrc(trackKey);
  if (custom) {
    const lines = parseLrc(custom);
    if (lines.length > 0) {
      return { status: 'ok', lines, source: 'custom' };
    }
    return { status: 'plain', lines: [], plainText: custom.trim(), source: 'custom' };
  }

  // 2. Do not falsely match long nonstop / mashup / liên khúc mixes to a single 3-minute song
  if (isLikelyMixOrNonstop(fullTitle, durationMs)) {
    return { status: 'is_mix', lines: [] };
  }

  const parsed = extractLyricsQuery(fullTitle, artist);
  const targetTitle = parsed.title;
  const targetArtist = parsed.artistFromTitle || parsed.cleanArtist;
  const cacheKey = `${normalizeText(targetTitle)}|${normalizeText(targetArtist)}`;
  if (!normalizeText(targetTitle) || normalizeText(targetTitle).length < 2) {
    return { status: 'not_found', lines: [] };
  }

  // 3. Check v2 cache
  const cache = readJsonMap<LyricsResult>(LYRICS_CACHE_KEY);
  if (cache[cacheKey] && cache[cacheKey].status === 'ok') {
    return cache[cacheKey];
  }

  const searchTerms = Array.from(
    new Set(
      [
        targetArtist ? `${targetTitle} ${targetArtist}` : '',
        targetTitle,
      ]
        .map((s) => s.trim())
        .filter((s) => s.length >= 2),
    ),
  );
  const targetSec = durationMs && durationMs > 0 ? durationMs / 1000 : 0;

  try {
    let bestItem: LrcLibItem | null = null;
    let bestScore = 0;

    for (const term of searchTerms) {
      const url = `https://lrclib.net/api/search?q=${encodeURIComponent(term)}`;
      const res = await fetch(url, { signal });
      if (!res.ok) continue;
      const items = (await res.json()) as LrcLibItem[];
      if (!Array.isArray(items) || !items.length) continue;

      for (const it of items) {
        if (!it.syncedLyrics?.trim() && !it.plainLyrics?.trim()) continue;
        const s = scoreCandidate(it, targetTitle, targetArtist, targetSec);
        if (s > bestScore) {
          bestScore = s;
          bestItem = it;
        }
      }

      // If we already found a strong verified match with synced lyrics, stop searching
      if (bestScore >= 85 && bestItem?.syncedLyrics?.trim()) break;
    }

    // Require minimum confidence score of 58 to avoid showing wrong songs!
    if (!bestItem || bestScore < 58) {
      return { status: 'not_found', lines: [] };
    }

    if (bestItem.syncedLyrics?.trim()) {
      const lines = parseLrc(bestItem.syncedLyrics);
      if (lines.length > 0) {
        const result: LyricsResult = {
          status: 'ok',
          lines,
          trackName: bestItem.trackName,
          artistName: bestItem.artistName,
          source: 'lrclib',
        };
        cache[cacheKey] = result;
        writeJsonMap(LYRICS_CACHE_KEY, cache);
        return result;
      }
    }

    if (bestItem.plainLyrics?.trim()) {
      const result: LyricsResult = {
        status: 'plain',
        lines: [],
        plainText: bestItem.plainLyrics.trim(),
        trackName: bestItem.trackName,
        artistName: bestItem.artistName,
        source: 'lrclib',
      };
      cache[cacheKey] = result;
      writeJsonMap(LYRICS_CACHE_KEY, cache);
      return result;
    }

    return { status: 'not_found', lines: [] };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { status: 'error', lines: [] };
  }
}
