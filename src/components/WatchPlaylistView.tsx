import React, { useMemo, useState } from 'react';
import { Heart, Music, Plus, Search, Trash2, X } from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { AccentColor, SavedTrack, Song } from '../types/music';
import { ACCENT_THEMES, THUMB_GRADIENTS, cleanSongTitle } from '../utils/musicUtils';

interface WatchPlaylistViewProps {
  songs: Song[];
  onlineSongs: Song[];
  currentIndex: number;
  isPlaying: boolean;
  offlineMode: boolean;
  savedTracks: SavedTrack[];
  scStatus: 'loading' | 'ready' | 'error';
  accentColor: AccentColor;
  favoriteIds: string[];
  onSelectSong: (idx: number) => void;
  onSelectSearchResult: (source: 'online' | 'offline', index: number) => void;
  onSwitchOnline: () => void;
  onSwitchOffline: () => void;
  onPickOfflineFiles: () => void;
  onClearOffline: () => void;
  onToggleFavorite: (key: string) => void;
  onDeleteSong: (idx: number) => void;
}

interface DisplayRow {
  key: string;
  favKey: string;
  source: 'online' | 'offline';
  index: number;
  title: string;
  artist: string;
  duration: string;
  artworkUrl?: string;
  isCurrent: boolean;
  canDelete: boolean;
}

function normalizeSearch(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function getSongFavKey(fullTitle: string, fallbackTitle: string): string {
  return (fullTitle || fallbackTitle).trim().toLowerCase();
}

export const WatchPlaylistView: React.FC<WatchPlaylistViewProps> = ({
  songs,
  onlineSongs,
  currentIndex,
  isPlaying,
  offlineMode,
  savedTracks,
  scStatus,
  accentColor,
  favoriteIds,
  onSelectSong,
  onSelectSearchResult,
  onSwitchOnline,
  onSwitchOffline,
  onPickOfflineFiles,
  onClearOffline,
  onToggleFavorite,
  onDeleteSong,
}) => {
  const m = useWatchMetrics();
  const theme = ACCENT_THEMES[accentColor];
  const [confirmClear, setConfirmClear] = useState(false);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'fav'>('all');

  const favSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const handleOfflineClick = () => {
    if (!offlineMode && savedTracks.length > 0) {
      onSwitchOffline();
    } else {
      onPickOfflineFiles();
    }
  };

  const isSearching = query.trim().length > 0;

  const rows = useMemo<DisplayRow[]>(() => {
    const q = normalizeSearch(query);

    if (isSearching) {
      const combined: DisplayRow[] = [];

      onlineSongs.forEach((song, idx) => {
        const hay = normalizeSearch(`${song.title} ${song.fullTitle} ${song.artist}`);
        if (!hay.includes(q)) return;
        const favKey = getSongFavKey(song.fullTitle, song.title);
        if (filterMode === 'fav' && !favSet.has(favKey)) return;
        combined.push({
          key: `on-${song.id}-${idx}`,
          favKey,
          source: 'online',
          index: idx,
          title: song.title,
          artist: song.artist || 'Online',
          duration: song.duration,
          artworkUrl: song.artworkUrl,
          isCurrent: !offlineMode && idx === currentIndex,
          canDelete: !offlineMode,
        });
      });

      savedTracks.forEach((track, idx) => {
        const rawName = track.name.replace(/\.[^/.]+$/, '');
        const cleanTitle = cleanSongTitle(rawName);
        const hay = normalizeSearch(`${cleanTitle} ${rawName} offline`);
        if (!hay.includes(q)) return;
        const favKey = getSongFavKey(rawName, cleanTitle);
        if (filterMode === 'fav' && !favSet.has(favKey)) return;
        combined.push({
          key: `off-${track.id ?? idx}-${idx}`,
          favKey,
          source: 'offline',
          index: idx,
          title: cleanTitle,
          artist: 'Offline',
          duration: '--:--',
          isCurrent: offlineMode && idx === currentIndex,
          canDelete: offlineMode,
        });
      });

      return combined;
    }

    const mapped = songs.map<DisplayRow>((song, idx) => ({
      key: `${song.id}-${idx}`,
      favKey: getSongFavKey(song.fullTitle, song.title),
      source: offlineMode ? 'offline' : 'online',
      index: idx,
      title: song.title,
      artist: song.artist,
      duration: song.duration,
      artworkUrl: song.artworkUrl,
      isCurrent: idx === currentIndex,
      canDelete: true,
    }));

    return filterMode === 'fav' ? mapped.filter((r) => favSet.has(r.favKey)) : mapped;
  }, [
    currentIndex,
    favSet,
    filterMode,
    isSearching,
    offlineMode,
    onlineSongs,
    query,
    savedTracks,
    songs,
  ]);

  const favCountInActive = useMemo(() => {
    return songs.reduce(
      (acc, song) => acc + (favSet.has(getSongFavKey(song.fullTitle, song.title)) ? 1 : 0),
      0,
    );
  }, [favSet, songs]);

  const ctrlH = m.round ? 28 : m.tier === 'micro' ? 28 : m.tier === 'large' ? 34 : 31;
  const thumbSize = m.round ? 24 : m.tier === 'micro' ? 24 : m.tier === 'large' ? 32 : 28;
  const isMicro = m.tier === 'micro';
  const compactTopBar = isMicro || m.round;

  return (
    <div
      className="relative flex flex-col h-full w-full"
      style={{ paddingLeft: m.padX, paddingRight: m.padX }}
      data-no-swipe="true"
    >
      {/* Top Toolbar: Rounded search bar + 2 quick filter buttons (Tất cả / Yêu thích ♥) */}
      <div
        className="flex items-center gap-1 pb-1.5 shrink-0"
        style={
          m.round
            ? {
                paddingLeft: Math.max(4, Math.round(m.roundHeaderPadX - m.padX) - 10),
                paddingRight: Math.max(4, Math.round(m.roundHeaderPadX - m.padX) - 10),
                paddingTop: 2,
              }
            : undefined
        }
      >
        <div className="relative flex items-center flex-1 min-w-0">
          <Search
            className="absolute left-2 w-3 h-3 text-zinc-400 pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isMicro ? 'Tìm...' : 'Tìm bài hát...'}
            className="w-full rounded-full glass-input pr-5 text-white placeholder:text-white/45 focus:outline-none focus:border-white/40 transition-colors"
            style={{
              height: ctrlH,
              fontSize: isMicro ? 10 : m.tier === 'large' ? 12 : 11,
              paddingLeft: 24,
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-1.5 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setFilterMode('all')}
          className={`px-2 rounded-full font-semibold whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer border ${
            filterMode === 'all'
              ? 'border-white/35 glass-gloss'
              : 'glass-chip text-zinc-200 hover:text-white'
          }`}
          style={{
            height: ctrlH,
            fontSize: isMicro ? 9.5 : 10.5,
            ...(filterMode === 'all'
              ? {
                  backgroundColor: theme.hex,
                  color: theme.contrastText,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.45), 0 0 12px ${theme.glow}`,
                }
              : undefined),
          }}
        >
          Tất cả
        </button>

        <button
          type="button"
          onClick={() => setFilterMode('fav')}
          className={`px-2 rounded-full font-semibold whitespace-nowrap shrink-0 flex items-center gap-0.5 active:scale-95 transition-all cursor-pointer border ${
            filterMode === 'fav'
              ? 'border-white/35 glass-gloss'
              : 'glass-chip text-zinc-200 hover:text-white'
          }`}
          style={{
            height: ctrlH,
            fontSize: isMicro ? 9.5 : 10.5,
            ...(filterMode === 'fav'
              ? {
                  backgroundColor: '#ff2e88',
                  color: '#ffffff',
                  boxShadow: '0 0 10px rgba(255,46,136,0.55)',
                }
              : undefined),
          }}
          aria-label="Lọc bài hát yêu thích"
        >
          <span className="truncate">{compactTopBar ? '' : 'Yêu thích'}</span>
          <Heart
            className={`${compactTopBar ? 'w-3 h-3' : 'w-2.5 h-2.5'} ${
              filterMode === 'fav' || favCountInActive > 0
                ? 'fill-current text-white'
                : ''
            }`}
          />
        </button>
      </div>

      {/* Slim Source Switcher + Count Row */}
      <div
        className="flex items-center justify-between gap-1 pb-1.5 shrink-0"
        style={{
          fontSize: compactTopBar ? 9.5 : 10.5,
          ...(m.round
            ? {
                paddingLeft: Math.max(4, Math.round((m.roundHeaderPadX - m.padX) * 0.65)),
                paddingRight: Math.max(4, Math.round((m.roundHeaderPadX - m.padX) * 0.65)),
              }
            : undefined),
        }}
      >
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onSwitchOnline}
            className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer transition-colors ${
              !offlineMode
                ? 'bg-white/15 text-white border border-white/25'
                : 'text-zinc-400 hover:text-white border border-transparent'
            }`}
          >
            Online
          </button>
          <button
            type="button"
            onClick={handleOfflineClick}
            className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              offlineMode
                ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/40'
                : 'text-zinc-400 hover:text-white border border-transparent'
            }`}
          >
            {savedTracks.length ? `Offline (${savedTracks.length})` : 'Offline'}
          </button>
          <button
            type="button"
            onClick={onPickOfflineFiles}
            aria-label="Thêm nhạc từ máy"
            title="Thêm file MP3/nhạc offline"
            className="w-5 h-5 rounded-full glass-surface text-zinc-200 flex items-center justify-center active:scale-95 cursor-pointer shrink-0"
          >
            <Plus className="w-3 h-3" />
          </button>
          {offlineMode && savedTracks.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              aria-label="Xóa tất cả nhạc offline"
              title="Xóa tất cả nhạc offline"
              className="w-5 h-5 rounded-full bg-red-500/15 text-red-400 flex items-center justify-center active:scale-95 cursor-pointer shrink-0"
            >
              <Trash2 className="w-2.5 h-2.5" />
            </button>
          )}
        </div>

        <span className="font-mono-num text-zinc-400 shrink-0">
          {rows.length > 0
            ? isSearching || filterMode === 'fav'
              ? `${rows.length} bài`
              : `${currentIndex + 1}/${songs.length}`
            : '0 bài'}
        </span>
      </div>

      {/* Scrollable Glass Song Cards */}
      <div
        className={`flex-1 min-h-0 watch-scroll pr-0.5 space-y-1.5 ${
          m.round ? 'pt-0.5 pb-5' : 'pb-2'
        }`}
      >
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-3 gap-2">
            {filterMode === 'fav' ? (
              <Heart className="w-6 h-6 text-zinc-600" />
            ) : isSearching ? (
              <Search className="w-5 h-5 text-zinc-600" />
            ) : (
              <Music className="w-6 h-6 text-zinc-600" />
            )}
            <p className="text-zinc-400 leading-snug" style={{ fontSize: m.bodyPx }}>
              {isSearching
                ? `Không tìm thấy "${query.trim()}"`
                : filterMode === 'fav'
                  ? 'Chưa có bài yêu thích nào. Chạm ♥ để lưu!'
                  : offlineMode
                    ? 'Chưa có bài nhạc offline nào.'
                    : scStatus === 'error'
                      ? 'Không tải được danh sách SoundCloud.'
                      : 'Đang kết nối playlist...'}
            </p>
            {!isSearching && filterMode === 'all' && (
              <button
                type="button"
                onClick={onPickOfflineFiles}
                className="mt-1 px-3 py-1.5 rounded-full bg-cyan-500/20 border border-cyan-400/35 text-cyan-300 font-semibold active:scale-95 cursor-pointer"
                style={{ fontSize: isMicro ? 10 : 11 }}
              >
                Chọn nhạc trong máy
              </button>
            )}
          </div>
        ) : (
          rows.map((item, rIdx) => {
            const bg = THUMB_GRADIENTS[item.index % THUMB_GRADIENTS.length];
            const isFav = favSet.has(item.favKey);
            return (
              <div
                key={item.key}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (isSearching) {
                    onSelectSearchResult(item.source, item.index);
                  } else {
                    onSelectSong(item.index);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isSearching) {
                      onSelectSearchResult(item.source, item.index);
                    } else {
                      onSelectSong(item.index);
                    }
                  }
                }}
                className={`w-full flex items-center gap-2 rounded-2xl px-2 text-left transition-all cursor-pointer ${
                  item.isCurrent
                    ? 'glass-surface text-white'
                    : 'glass-chip text-zinc-100 hover:bg-white/[0.11] active:bg-white/[0.15]'
                }`}
                style={{
                  minHeight: m.rowMinH,
                  paddingTop: 6,
                  paddingBottom: 6,
                  ...(item.isCurrent
                    ? {
                        borderColor: `${theme.hex}bb`,
                        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.38), 0 0 14px ${theme.softBg}, inset 0 0 14px ${theme.softBg}`,
                      }
                    : undefined),
                }}
              >
                {/* Left Album Art / Disc Index / 3 Bouncing Mini EQ Bars */}
                <div
                  className="relative overflow-hidden rounded-lg flex items-center justify-center font-bold text-white shrink-0 border border-white/15"
                  style={{
                    width: thumbSize,
                    height: thumbSize,
                    background: item.isCurrent ? theme.hex : bg,
                    color: item.isCurrent ? theme.contrastText : '#ffffff',
                    boxShadow: item.isCurrent ? `0 0 10px ${theme.glow}` : undefined,
                  }}
                >
                  {item.artworkUrl && (
                    <img
                      src={item.artworkUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}
                  {item.isCurrent && isPlaying ? (
                    <span
                      className={`relative z-10 inline-flex items-end gap-[2px] h-3 ${
                        item.artworkUrl ? 'bg-black/50 px-1 py-0.5 rounded' : ''
                      }`}
                    >
                      <span
                        className="w-[2px] h-3 rounded-full eq-bar"
                        style={{
                          backgroundColor: item.artworkUrl ? '#ffffff' : theme.contrastText,
                        }}
                      />
                      <span
                        className="w-[2px] h-3 rounded-full eq-bar"
                        style={{
                          backgroundColor: item.artworkUrl ? '#ffffff' : theme.contrastText,
                          animationDelay: '0.18s',
                        }}
                      />
                      <span
                        className="w-[2px] h-3 rounded-full eq-bar"
                        style={{
                          backgroundColor: item.artworkUrl ? '#ffffff' : theme.contrastText,
                          animationDelay: '0.36s',
                        }}
                      />
                    </span>
                  ) : !item.artworkUrl ? (
                    <span className="font-mono-num text-[10px]">
                      {String(isSearching ? rIdx + 1 : item.index + 1).padStart(2, '0')}
                    </span>
                  ) : null}
                </div>

                {/* Title + Meta */}
                <div className="flex-1 min-w-0">
                  <div
                    className="truncate font-semibold"
                    style={{
                      fontSize: m.bodyPx,
                      color: item.isCurrent ? theme.hex : '#ffffff',
                    }}
                  >
                    {item.title}
                  </div>
                  {(item.artist || isSearching) && !isMicro && (
                    <div
                      className="truncate text-zinc-400"
                      style={{ fontSize: m.tier === 'large' ? 11 : 9.5 }}
                    >
                      {isSearching && (
                        <span
                          className={
                            item.source === 'offline'
                              ? 'text-cyan-400 font-semibold mr-1'
                              : 'text-pink-400 font-semibold mr-1'
                          }
                        >
                          {item.source === 'offline' ? 'Offline' : 'Online'}
                        </span>
                      )}
                      {item.artist}
                      {item.duration && item.duration !== '--:--'
                        ? `${item.artist ? ' · ' : ''}${item.duration}`
                        : ''}
                    </div>
                  )}
                </div>

                {/* Right Action Icons: Heart ♥ & Trash Delete */}
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(item.favKey);
                    }}
                    aria-label={isFav ? 'Bỏ yêu thích' : 'Yêu thích bài hát'}
                    className={`rounded-full flex items-center justify-center active:scale-90 transition-colors cursor-pointer ${
                      isMicro ? 'w-6 h-6' : 'w-7 h-7'
                    } ${
                      isFav
                        ? 'text-[#ff2e88] bg-[#ff2e88]/15'
                        : 'text-zinc-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Heart
                      className={`${isMicro ? 'w-3 h-3' : 'w-3.5 h-3.5'} ${
                        isFav ? 'fill-current' : ''
                      }`}
                    />
                  </button>

                  {item.canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSong(item.index);
                      }}
                      aria-label={`Xóa ${item.title}`}
                      className={`rounded-full flex items-center justify-center text-zinc-500 hover:text-red-400 hover:bg-red-500/15 active:scale-90 transition-colors cursor-pointer ${
                        isMicro ? 'w-6 h-6' : 'w-7 h-7'
                      }`}
                    >
                      <Trash2 className={isMicro ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* In-app clear offline confirmation modal */}
      {confirmClear && (
        <div className="absolute inset-0 z-30 glass-backdrop flex items-center justify-center p-4">
          <div
            className={`w-full flex flex-col items-center text-center glass-modal p-3.5 ${
              m.round ? 'rounded-[28px]' : 'rounded-[24px]'
            }`}
            style={{ maxWidth: m.round ? m.roundModalMaxW : 270 }}
          >
            <Trash2 className="w-6 h-6 text-red-400 mb-2" />
            <p className="text-[13px] font-semibold text-white">
              Xóa {savedTracks.length} bài offline?
            </p>
            <p className="text-[11px] text-zinc-300/80 mt-1 mb-4">
              Hành động này sẽ xóa nhạc đã lưu trong trình duyệt.
            </p>
            <div className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="flex-1 h-10 rounded-full glass-chip text-white text-[12px] font-semibold cursor-pointer active:scale-95"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmClear(false);
                onClearOffline();
              }}
              className="flex-1 h-10 rounded-full bg-red-500 border border-red-300/50 glass-gloss text-white text-[12px] font-semibold cursor-pointer active:scale-95 shadow-[0_0_12px_rgba(239,68,68,0.4)]"
            >
              Xóa
            </button>
          </div>
          </div>
        </div>
      )}
    </div>
  );
};
