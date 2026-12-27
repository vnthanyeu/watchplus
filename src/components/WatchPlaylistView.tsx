import React, { useMemo, useRef, useState } from 'react';
import { Music, Search, Trash2, X } from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { SavedTrack, Song } from '../types/music';
import { THUMB_GRADIENTS, cleanSongTitle } from '../utils/musicUtils';

interface WatchPlaylistViewProps {
  songs: Song[];
  onlineSongs: Song[];
  currentIndex: number;
  isPlaying: boolean;
  offlineMode: boolean;
  savedTracks: SavedTrack[];
  scStatus: 'loading' | 'ready' | 'error';
  onSelectSong: (idx: number) => void;
  onSelectSearchResult: (source: 'online' | 'offline', index: number) => void;
  onSwitchOnline: () => void;
  onSwitchOffline: () => void;
  onPickOfflineFiles: () => void;
  onClearOffline: () => void;
}

interface SearchItem {
  key: string;
  source: 'online' | 'offline';
  index: number;
  title: string;
  fullTitle: string;
  artist: string;
  duration: string;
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

export const WatchPlaylistView: React.FC<WatchPlaylistViewProps> = ({
  songs,
  onlineSongs,
  currentIndex,
  isPlaying,
  offlineMode,
  savedTracks,
  scStatus,
  onSelectSong,
  onSelectSearchResult,
  onSwitchOnline,
  onSwitchOffline,
  onPickOfflineFiles,
  onClearOffline,
}) => {
  const m = useWatchMetrics();
  const [confirmClear, setConfirmClear] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const handleOfflineClick = () => {
    if (!offlineMode && savedTracks.length > 0) {
      onSwitchOffline();
    } else {
      onPickOfflineFiles();
    }
  };

  const toggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => searchInputRef.current?.focus(), 60);
      } else {
        setQuery('');
      }
      return next;
    });
  };

  // Unified search across both Online (SoundCloud) and Offline (saved IndexedDB tracks)
  const searchResults = useMemo<SearchItem[]>(() => {
    const q = normalizeSearch(query);
    if (!q) return [];

    const combined: SearchItem[] = [];

    onlineSongs.forEach((song, idx) => {
      const haystack = normalizeSearch(
        `${song.title} ${song.fullTitle} ${song.artist}`,
      );
      if (haystack.includes(q)) {
        combined.push({
          key: `on-${song.id}-${idx}`,
          source: 'online',
          index: idx,
          title: song.title,
          fullTitle: song.fullTitle,
          artist: song.artist,
          duration: song.duration,
        });
      }
    });

    savedTracks.forEach((track, idx) => {
      const rawName = track.name.replace(/\.[^/.]+$/, '');
      const cleanTitle = cleanSongTitle(rawName);
      const haystack = normalizeSearch(`${cleanTitle} ${rawName} offline`);
      if (haystack.includes(q)) {
        combined.push({
          key: `off-${track.id ?? idx}-${idx}`,
          source: 'offline',
          index: idx,
          title: cleanTitle,
          fullTitle: rawName,
          artist: 'Nhạc offline',
          duration: '--:--',
        });
      }
    });

    return combined;
  }, [onlineSongs, query, savedTracks]);

  const isSearching = searchOpen && query.trim().length > 0;
  const ctrlH = m.tier === 'micro' ? 30 : m.tier === 'large' ? 40 : 34;

  return (
    <div
      className="relative flex flex-col h-full w-full"
      style={{ paddingLeft: m.padX, paddingRight: m.padX }}
      data-no-swipe={searchOpen ? 'true' : undefined}
    >
      {/* Top source segmented switcher + Search button */}
      <div className="flex items-center gap-1.5 pb-1.5 shrink-0">
        <div className="flex flex-1 min-w-0 p-0.5 rounded-xl bg-zinc-900 border border-white/10">
          <button
            type="button"
            onClick={onSwitchOnline}
            className={`flex-1 rounded-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              !offlineMode
                ? 'bg-[#ff2e88] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
            style={{
              height: ctrlH,
              fontSize: m.tier === 'micro' ? 10 : m.tier === 'large' ? 12.5 : 11,
            }}
          >
            Online
          </button>
          <button
            type="button"
            onClick={handleOfflineClick}
            className={`flex-1 rounded-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              offlineMode
                ? 'bg-cyan-500 text-black'
                : 'text-zinc-400 hover:text-white'
            }`}
            style={{
              height: ctrlH,
              fontSize: m.tier === 'micro' ? 10 : m.tier === 'large' ? 12.5 : 11,
            }}
          >
            {savedTracks.length ? `Offline (${savedTracks.length})` : 'Offline'}
          </button>
        </div>

        <button
          type="button"
          onClick={toggleSearch}
          aria-label="Tìm kiếm bài hát"
          title="Tìm kiếm cả online và offline"
          className={`rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-colors cursor-pointer ${
            searchOpen
              ? 'bg-[#ff2e88] text-white'
              : 'bg-white/10 text-white hover:bg-white/20'
          }`}
          style={{ width: ctrlH + 4, height: ctrlH + 4 }}
        >
          {searchOpen ? (
            <X className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          ) : (
            <Search className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          )}
        </button>

        {offlineMode && savedTracks.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            aria-label="Xóa nhạc offline"
            title="Xóa nhạc offline đã lưu"
            className="rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
            style={{ width: ctrlH + 4, height: ctrlH + 4 }}
          >
            <Trash2 className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>
        )}
      </div>

      {/* Expandable Unified Search Bar */}
      {searchOpen && (
        <div className="relative flex items-center pb-1.5 shrink-0" data-no-swipe="true">
          <Search className="absolute left-2.5 w-3.5 h-3.5 text-zinc-400 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm online & offline..."
            className="w-full rounded-xl bg-zinc-900 border border-white/15 pl-8 pr-7 text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#ff2e88]"
            style={{ height: ctrlH + 2, fontSize: m.bodyPx }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xóa từ khóa"
              className="absolute right-2 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Quiet metadata header */}
      <div
        className="flex items-center justify-between px-1 pb-1.5 text-zinc-400 shrink-0"
        style={{ fontSize: m.tier === 'micro' ? 9.5 : 11 }}
      >
        <span>
          {isSearching
            ? 'Kết quả online & offline'
            : offlineMode
              ? 'Nhạc đã lưu'
              : 'SoundCloud'}
        </span>
        <span className="font-mono-num">
          {isSearching
            ? `${searchResults.length} bài`
            : songs.length > 0
              ? `${currentIndex + 1} / ${songs.length}`
              : '0 / 0'}
        </span>
      </div>

      {/* Scrollable auto-scaled touch rows */}
      <div className="flex-1 min-h-0 watch-scroll pr-0.5 space-y-1 pb-2">
        {isSearching ? (
          searchResults.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-3 gap-1.5">
              <Search className="w-5 h-5 text-zinc-600" />
              <p className="text-zinc-400" style={{ fontSize: m.bodyPx }}>
                Không tìm thấy "{query.trim()}"
              </p>
            </div>
          ) : (
            searchResults.map((item, rIdx) => {
              const isCurrent =
                (item.source === 'offline') === offlineMode &&
                item.index === currentIndex;
              const bg = THUMB_GRADIENTS[rIdx % THUMB_GRADIENTS.length];
              const thumbSize = m.tier === 'micro' ? 24 : m.tier === 'large' ? 32 : 28;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectSearchResult(item.source, item.index)}
                  className={`w-full flex items-center gap-2 rounded-2xl px-2 text-left transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-zinc-800/90 text-white'
                      : 'bg-zinc-950 text-zinc-200 hover:bg-zinc-900 active:bg-zinc-800'
                  }`}
                  style={{ minHeight: m.rowMinH, paddingTop: 6, paddingBottom: 6 }}
                >
                  <div
                    className="rounded-lg flex items-center justify-center font-bold text-white shrink-0"
                    style={{ width: thumbSize, height: thumbSize, background: bg }}
                  >
                    <span className="text-[11px]">♪</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div
                      className={`truncate font-medium ${
                        isCurrent ? 'text-[#ff70ae]' : 'text-white'
                      }`}
                      style={{ fontSize: m.bodyPx }}
                    >
                      {item.title}
                    </div>
                    <div
                      className="truncate text-zinc-400"
                      style={{ fontSize: m.tier === 'large' ? 11 : 10 }}
                    >
                      <span
                        className={
                          item.source === 'offline'
                            ? 'text-cyan-400 font-semibold'
                            : 'text-pink-400 font-semibold'
                        }
                      >
                        {item.source === 'offline' ? 'Offline' : 'Online'}
                      </span>
                      {item.artist ? ` · ${item.artist}` : ''}
                    </div>
                  </div>
                </button>
              );
            })
          )
        ) : songs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-3 gap-2">
            <Music className="w-6 h-6 text-zinc-600" />
            <p
              className="text-zinc-400 leading-snug"
              style={{ fontSize: m.bodyPx }}
            >
              {offlineMode
                ? 'Chưa có bài nhạc offline nào.'
                : scStatus === 'error'
                  ? 'Không tải được danh sách SoundCloud.'
                  : 'Đang kết nối playlist...'}
            </p>
            <button
              type="button"
              onClick={onPickOfflineFiles}
              className="mt-1 px-3 py-2 rounded-xl bg-cyan-500/20 text-cyan-300 font-semibold active:scale-95 cursor-pointer"
              style={{ fontSize: m.tier === 'micro' ? 10.5 : 11.5 }}
            >
              Chọn nhạc trong máy
            </button>
          </div>
        ) : (
          songs.map((song, idx) => {
            const active = idx === currentIndex;
            const bg = THUMB_GRADIENTS[idx % THUMB_GRADIENTS.length];
            const thumbSize = m.tier === 'micro' ? 24 : m.tier === 'large' ? 32 : 28;
            return (
              <button
                key={song.id}
                type="button"
                onClick={() => onSelectSong(idx)}
                className={`w-full flex items-center gap-2 rounded-2xl px-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-800/90 text-white'
                    : 'bg-zinc-950 text-zinc-200 hover:bg-zinc-900 active:bg-zinc-800'
                }`}
                style={{ minHeight: m.rowMinH, paddingTop: 6, paddingBottom: 6 }}
              >
                <div
                  className="rounded-lg flex items-center justify-center font-bold text-white shrink-0"
                  style={{ width: thumbSize, height: thumbSize, background: bg }}
                >
                  {active && isPlaying ? (
                    <span className="inline-flex items-end gap-[2px] h-3">
                      <span className="w-[2px] h-3 bg-white eq-bar" />
                      <span
                        className="w-[2px] h-3 bg-white eq-bar"
                        style={{ animationDelay: '0.18s' }}
                      />
                      <span
                        className="w-[2px] h-3 bg-white eq-bar"
                        style={{ animationDelay: '0.36s' }}
                      />
                    </span>
                  ) : (
                    <span className="font-mono-num text-[10px]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div
                    className={`truncate font-medium ${
                      active ? 'text-[#ff70ae]' : 'text-white'
                    }`}
                    style={{ fontSize: m.bodyPx }}
                  >
                    {song.title}
                  </div>
                  {song.artist && m.tier !== 'micro' && (
                    <div
                      className="truncate text-zinc-400"
                      style={{ fontSize: m.tier === 'large' ? 11.5 : 10 }}
                    >
                      {song.artist}
                    </div>
                  )}
                </div>

                {m.width >= 230 && (
                  <span
                    className="font-mono-num text-zinc-400 shrink-0"
                    style={{ fontSize: m.tier === 'micro' ? 9.5 : 10.5 }}
                  >
                    {song.duration}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* In-app clear offline confirmation modal */}
      {confirmClear && (
        <div className="absolute inset-0 z-30 bg-black/90 flex flex-col items-center justify-center p-4 text-center rounded-2xl">
          <Trash2 className="w-6 h-6 text-red-400 mb-2" />
          <p className="text-[13px] font-semibold text-white">
            Xóa {savedTracks.length} bài offline?
          </p>
          <p className="text-[11px] text-zinc-400 mt-1 mb-4">
            Hành động này sẽ xóa nhạc đã lưu trong trình duyệt.
          </p>
          <div className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="flex-1 h-10 rounded-xl bg-zinc-800 text-white text-[12px] font-semibold cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmClear(false);
                onClearOffline();
              }}
              className="flex-1 h-10 rounded-xl bg-red-600 text-white text-[12px] font-semibold cursor-pointer"
            >
              Xóa
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
