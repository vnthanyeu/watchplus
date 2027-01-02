import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { AccentColor, Song } from '../types/music';
import {
  LyricsCandidate,
  LyricsResult,
  extractLyricsQuery,
  fetchSyncedLyrics,
  removeCustomLrc,
  saveCustomLrc,
  savePickedCandidate,
  searchLyricsCandidates,
} from '../utils/lyricsAndArt';
import { ACCENT_THEMES } from '../utils/musicUtils';

interface LyricsOverlayProps {
  song: Song | null;
  currentTimeMs: number;
  accentColor: AccentColor;
  onSeekRatio: (ratio: number) => void;
  onClose: () => void;
}

export const LyricsOverlay: React.FC<LyricsOverlayProps> = ({
  song,
  currentTimeMs,
  accentColor,
  onSeekRatio,
  onClose,
}) => {
  const m = useWatchMetrics();
  const accent = ACCENT_THEMES[accentColor];
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const lrcInputRef = useRef<HTMLInputElement | null>(null);
  const userScrollingUntilRef = useRef<number>(0);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LyricsResult>({ status: 'not_found', lines: [] });
  const [showSearch, setShowSearch] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [candidates, setCandidates] = useState<LyricsCandidate[] | null>(null);
  const [searchingCandidates, setSearchingCandidates] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [artFailed, setArtFailed] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);

  const trackKey = song ? (song.fullTitle || song.title || song.id).trim().toLowerCase() : '';

  useEffect(() => {
    setArtFailed(false);
  }, [song?.artworkUrl]);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    searchAbortRef.current?.abort();
    setCandidates(null);
    setSearchingCandidates(false);
    setSearchError(false);

    if (!song) {
      setResult({ status: 'not_found', lines: [] });
      return;
    }
    const q = extractLyricsQuery(song.fullTitle, song.artist);
    setSearchInput(q.title);
    setShowSearch(false);

    const ac = new AbortController();
    setLoading(true);
    fetchSyncedLyrics({
      trackKey,
      fullTitle: song.fullTitle || song.title,
      artist: song.artist,
      durationMs: song.durationMs,
      signal: ac.signal,
    })
      .then((res) => {
        if (!ac.signal.aborted) {
          setResult(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setResult({ status: 'error', lines: [] });
        setLoading(false);
      });

    return () => ac.abort();
  }, [song?.id, trackKey, reloadTick]);

  // Determine active synced line index using current playback time
  const activeIndex = useMemo(() => {
    if (result.status !== 'ok' || !result.lines.length) return -1;
    let idx = -1;
    for (let i = 0; i < result.lines.length; i++) {
      if (currentTimeMs + 180 >= result.lines[i].timeMs) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [currentTimeMs, result]);

  // Gently auto-scroll active lyric line into view
  useEffect(() => {
    if (activeIndex < 0) return;
    if (Date.now() < userScrollingUntilRef.current) return;
    const container = scrollRef.current;
    const target = activeLineRef.current;
    if (!container || !target) return;
    const targetTop =
      target.offsetTop - container.clientHeight / 2 + target.clientHeight / 2;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth',
    });
  }, [activeIndex]);

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!song || q.length < 2) return;
    searchAbortRef.current?.abort();
    const ac = new AbortController();
    searchAbortRef.current = ac;

    setSearchingCandidates(true);
    setSearchError(false);
    setCandidates(null);

    searchLyricsCandidates(q, song.durationMs, ac.signal)
      .then((list) => {
        if (ac.signal.aborted) return;
        setCandidates(list);
        setSearchingCandidates(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setCandidates([]);
        setSearchError(true);
        setSearchingCandidates(false);
      });
  };

  const handlePickCandidate = (cand: LyricsCandidate) => {
    if (!song) return;
    const saved = savePickedCandidate(trackKey, cand);
    setResult(saved);
    setCandidates(null);
    setSearchingCandidates(false);
    setSearchError(false);
    setShowSearch(false);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const toggleSearch = () => {
    setShowSearch((prev) => {
      if (prev) {
        searchAbortRef.current?.abort();
        setCandidates(null);
        setSearchingCandidates(false);
        setSearchError(false);
      }
      return !prev;
    });
  };

  const handleImportLrc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !song) return;
    try {
      const text = await file.text();
      if (!text.trim()) return;
      const saved = saveCustomLrc(trackKey, text);
      setResult(saved);
      setCandidates(null);
      setShowSearch(false);
    } catch {
      setResult({ status: 'error', lines: [] });
    }
  };

  const handleClearCustom = () => {
    if (!song) return;
    removeCustomLrc(trackKey);
    setReloadTick((v) => v + 1);
  };

  const formatDurationSec = (sec: number) => {
    if (!sec || sec <= 0) return '--:--';
    const mins = Math.floor(sec / 60);
    const rem = Math.round(sec % 60);
    return `${mins}:${String(rem).padStart(2, '0')}`;
  };

  const handleLineSeek = (timeMs: number) => {
    if (!song?.durationMs || song.durationMs <= 0) return;
    const ratio = Math.max(0, Math.min(1, timeMs / song.durationMs));
    onSeekRatio(ratio);
  };

  const padX = m.round ? Math.max(24, Math.round(m.roundContentPadX * 0.72)) : 12;
  const isCompact = m.round || m.tier === 'micro';

  return (
    <div
      data-no-swipe="true"
      className="absolute inset-0 z-30 flex flex-col overflow-hidden"
    >
      {/* Blurred album art backdrop behind Liquid Glass lyrics sheet */}
      <div className="pointer-events-none absolute inset-0 bg-black/78" />
      {song?.artworkUrl && !artFailed && (
        <img
          src={song.artworkUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setArtFailed(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-125 opacity-32 blur-2xl"
        />
      )}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 18%, ${accent.softBg} 0%, rgba(0,0,0,0.72) 72%)`,
        }}
      />

      {/* Header */}
      <div
        className="relative z-10 flex items-center justify-between gap-2 shrink-0 border-b border-white/12 pb-1.5"
        style={{
          paddingTop: m.round ? 10 : 6,
          paddingLeft: m.round ? Math.max(padX, 34) : 10,
          paddingRight: m.round ? Math.max(padX, 34) : 10,
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 border border-white/30 bg-white/10 flex items-center justify-center">
            {song?.artworkUrl && !artFailed ? (
              <img
                src={song.artworkUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setArtFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Disc3 className="w-4 h-4 text-white/70" />
            )}
          </div>
          <div className="min-w-0">
            <p
              className="font-bold text-white truncate leading-tight"
              style={{ fontSize: isCompact ? 10.5 : 12 }}
            >
              {song?.title || 'Lời bài hát'}
            </p>
            <p
              className="text-white/65 truncate leading-tight"
              style={{ fontSize: isCompact ? 8.5 : 9.5 }}
            >
              {result.trackName
                ? `${result.trackName}${result.artistName ? ` · ${result.artistName}` : ''}`
                : result.source === 'custom'
                  ? 'Lời đã lưu riêng cho bài này'
                  : result.status === 'ok'
                    ? 'Lời đồng bộ · Chạm dòng để tua'
                    : result.status === 'is_mix'
                      ? 'Bản mix / Nonstop dài'
                      : 'Chạm đĩa để quay lại'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {result.source === 'custom' && (
            <button
              type="button"
              onClick={handleClearCustom}
              aria-label="Xóa lời tự nhập"
              title="Xóa lời tự nhập"
              className="w-6 h-6 rounded-full glass-chip text-red-300 flex items-center justify-center active:scale-95 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => lrcInputRef.current?.click()}
            aria-label="Nhập file .lrc"
            title="Chọn file .lrc"
            className="w-6 h-6 rounded-full glass-chip text-white/85 flex items-center justify-center active:scale-95 cursor-pointer"
          >
            <Upload className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={toggleSearch}
            aria-label="Tìm lời bài hát"
            title="Đổi lời khác"
            className={`w-6 h-6 rounded-full flex items-center justify-center active:scale-95 cursor-pointer ${
              showSearch ? 'bg-white/25 border border-white/45 text-white' : 'glass-chip text-white/85'
            }`}
          >
            <Search className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng lời bài hát"
            className="w-6 h-6 rounded-full glass-chip text-white flex items-center justify-center active:scale-95 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Hidden .lrc file picker */}
      <input
        ref={lrcInputRef}
        type="file"
        accept=".lrc,.txt,text/plain"
        className="hidden"
        onChange={handleImportLrc}
      />

      {/* Optional inline search bar */}
      {showSearch && (
        <form
          onSubmit={handleManualSearch}
          className="relative z-10 flex items-center gap-1.5 pt-1.5 pb-0.5 shrink-0"
          style={{ paddingLeft: padX, paddingRight: padX }}
        >
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Nhập tên bài hát..."
            className="flex-1 min-w-0 h-7 px-2.5 rounded-full glass-input text-white placeholder:text-white/45 focus:outline-none focus:border-white/45"
            style={{ fontSize: isCompact ? 10 : 11 }}
          />
          <button
            type="submit"
            className="h-7 px-2.5 rounded-full glass-gloss border border-white/35 text-white font-semibold cursor-pointer active:scale-95 shrink-0"
            style={{
              fontSize: isCompact ? 10 : 11,
              backgroundColor: accent.hex,
              color: accent.contrastText,
            }}
          >
            Tìm
          </button>
        </form>
      )}

      {/* Lyrics Body */}
      <div
        ref={scrollRef}
        onTouchStart={() => {
          userScrollingUntilRef.current = Date.now() + 3500;
        }}
        onWheel={() => {
          userScrollingUntilRef.current = Date.now() + 3500;
        }}
        className="relative z-10 flex-1 min-h-0 watch-scroll py-3"
        style={{ paddingLeft: padX, paddingRight: padX }}
      >
        {showSearch && (searchingCandidates || candidates !== null) ? (
          <div className="space-y-1.5 py-1">
            {searchingCandidates ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-white/75">
                <Loader2 className="w-5 h-5 animate-spin" style={{ color: accent.hex }} />
                <p style={{ fontSize: isCompact ? 10 : 11 }}>Đang tìm phiên bản khớp…</p>
              </div>
            ) : candidates && candidates.length > 0 ? (
              <>
                <p
                  className="text-white/60 text-center pb-0.5"
                  style={{ fontSize: isCompact ? 9 : 10 }}
                >
                  Chạm đúng bài để lưu lời ({candidates.length} kết quả)
                </p>
                {candidates.map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => handlePickCandidate(cand)}
                    className="w-full text-left rounded-2xl glass-surface px-2.5 py-2 flex items-center justify-between gap-2 active:scale-[0.98] transition-transform cursor-pointer hover:border-white/35"
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className="font-semibold text-white truncate leading-tight"
                        style={{ fontSize: isCompact ? 10 : 11.5 }}
                      >
                        {cand.trackName}
                      </p>
                      <p
                        className="text-white/60 truncate leading-tight mt-0.5"
                        style={{ fontSize: isCompact ? 8.5 : 9.5 }}
                      >
                        {cand.artistName} · {formatDurationSec(cand.durationSec)}
                      </p>
                    </div>
                    <span
                      className="shrink-0 px-1.5 py-0.5 rounded-full font-semibold border"
                      style={{
                        fontSize: isCompact ? 8 : 9,
                        ...(cand.hasSynced
                          ? {
                              backgroundColor: accent.softBg,
                              borderColor: `${accent.hex}66`,
                              color: '#ffffff',
                            }
                          : {
                              backgroundColor: 'rgba(255,255,255,0.08)',
                              borderColor: 'rgba(255,255,255,0.2)',
                              color: 'rgba(255,255,255,0.75)',
                            }),
                      }}
                    >
                      {cand.hasSynced ? 'Đồng bộ' : 'Chữ'}
                    </span>
                  </button>
                ))}
              </>
            ) : (
              <div className="py-8 flex flex-col items-center justify-center text-center gap-2 px-2">
                <p
                  className="font-semibold text-white/90"
                  style={{ fontSize: isCompact ? 10.5 : 11.5 }}
                >
                  {searchError
                    ? 'Không kết nối được kho lời bài hát'
                    : 'Không tìm thấy bản lời phù hợp'}
                </p>
                <p
                  className="text-white/55 leading-snug"
                  style={{ fontSize: isCompact ? 9 : 10 }}
                >
                  Thử gõ tên bài ngắn gọn hơn hoặc chọn file <span className="text-white/80">.lrc</span> từ máy.
                </p>
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-white/75">
            <Loader2 className="w-5 h-5 animate-spin" style={{ color: accent.hex }} />
            <p style={{ fontSize: isCompact ? 10.5 : 11.5 }}>Đang tìm lời bài hát…</p>
          </div>
        ) : result.status === 'ok' ? (
          <div className={`flex flex-col gap-2 py-8 ${m.round ? 'items-center text-center' : 'items-center text-center'}`}>
            {result.lines.map((line, idx) => {
              const isActive = idx === activeIndex;
              const isPast = activeIndex >= 0 && idx < activeIndex;
              return (
                <button
                  key={`${line.timeMs}-${idx}`}
                  ref={isActive ? activeLineRef : null}
                  type="button"
                  onClick={() => handleLineSeek(line.timeMs)}
                  className={`w-full max-w-[96%] rounded-xl px-2 py-1 transition-all duration-300 cursor-pointer leading-snug ${
                    isActive
                      ? 'font-bold text-white scale-[1.03]'
                      : isPast
                        ? 'font-medium text-white/40 hover:text-white/75'
                        : 'font-medium text-white/62 hover:text-white/90'
                  }`}
                  style={{
                    fontSize: isActive
                      ? isCompact
                        ? 13
                        : m.tier === 'large'
                          ? 16
                          : 14.5
                      : isCompact
                        ? 10.5
                        : m.tier === 'large'
                          ? 13
                          : 11.5,
                    ...(isActive
                      ? {
                          textShadow: `0 0 14px ${accent.glow}`,
                          background: accent.softBg,
                          border: `1px solid ${accent.hex}55`,
                        }
                      : { border: '1px solid transparent' }),
                  }}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
        ) : result.status === 'plain' && result.plainText ? (
          <div className="space-y-2 text-center py-2">
            <p className="text-amber-200/90 text-[10px] font-medium">
              Lời chưa có mốc thời gian đồng bộ
            </p>
            <p
              className="whitespace-pre-line text-white/90 leading-relaxed"
              style={{ fontSize: isCompact ? 11 : 12.5 }}
            >
              {result.plainText}
            </p>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2.5 px-2">
            <p
              className="font-semibold text-white/90"
              style={{ fontSize: isCompact ? 11 : 12.5 }}
            >
              {result.status === 'error'
                ? 'Không kết nối được kho lời bài hát'
                : result.status === 'is_mix'
                  ? 'Bản Nonstop / Liên khúc / Mix dài'
                  : 'Chưa tìm thấy lời khớp chính xác'}
            </p>
            <p
              className="text-white/55 leading-snug"
              style={{ fontSize: isCompact ? 9.5 : 10.5 }}
            >
              {result.status === 'is_mix' ? (
                <>
                  Không tự khớp lời 1 bài để tránh sai lời. Bạn có thể tự tìm tên bài hoặc chọn file{' '}
                  <span className="text-white/80">.lrc</span>.
                </>
              ) : (
                <>
                  Bạn có thể tìm theo tên gốc rồi chọn đúng bản, hoặc nhập file{' '}
                  <span className="text-white/80">.lrc</span> từ máy.
                </>
              )}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="h-8 px-3 rounded-full glass-chip text-white font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                style={{ fontSize: isCompact ? 10 : 11 }}
              >
                <Search className="w-3 h-3" />
                <span>Tìm lời</span>
              </button>
              <button
                type="button"
                onClick={() => lrcInputRef.current?.click()}
                className="h-8 px-3 rounded-full border border-white/35 glass-gloss font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                style={{
                  fontSize: isCompact ? 10 : 11,
                  backgroundColor: accent.hex,
                  color: accent.contrastText,
                }}
              >
                <Upload className="w-3 h-3" />
                <span>Chọn .lrc</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom slim dismiss hint */}
      <div
        className="relative z-10 flex items-center justify-center pb-2 pt-1 shrink-0"
        style={{ paddingLeft: padX, paddingRight: padX }}
      >
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1 rounded-full glass-chip text-white/90 font-semibold active:scale-95 cursor-pointer"
          style={{ fontSize: isCompact ? 9.5 : 10.5 }}
        >
          Về đĩa nhạc
        </button>
      </div>
    </div>
  );
};
