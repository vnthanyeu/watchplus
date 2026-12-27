import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RepeatMode,
  SCWidgetInstance,
  SCWidgetProgress,
  SCWidgetSound,
  SavedTrack,
  Song,
  WaveTheme,
} from '../types/music';
import {
  cleanSongTitle,
  dbAddTracks,
  dbClearTracks,
  dbGetAllTracks,
  formatClockMs,
  formatMs,
} from '../utils/musicUtils';

interface UseMusicPlayerOptions {
  onToast: (msg: string) => void;
}

export function useMusicPlayer({ onToast }: UseMusicPlayerOptions) {
  const scIframeRef = useRef<HTMLIFrameElement | null>(null);
  const scWidgetRef = useRef<SCWidgetInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);

  const [songs, setSongs] = useState<Song[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(0);
  const [waveTheme, setWaveTheme] = useState<WaveTheme>('pink');
  const [progressRatio, setProgressRatio] = useState(0);
  const [currentTimeText, setCurrentTimeText] = useState('00:00');
  const [totalTimeText, setTotalTimeText] = useState('--:--');
  const [scStatus, setScStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const [offlineMode, setOfflineMode] = useState(false);
  const [savedTracks, setSavedTracks] = useState<SavedTrack[]>([]);
  const [onlineLibrary, setOnlineLibrary] = useState<Song[]>([]);

  // Mirror refs to avoid stale closures inside SoundCloud & Audio event callbacks
  const songsRef = useRef<Song[]>([]);
  const currentIndexRef = useRef(0);
  const isShuffleRef = useRef(false);
  const repeatModeRef = useRef<RepeatMode>(0);
  const offlineModeRef = useRef(false);
  const onlineSongsRef = useRef<Song[]>([]);
  const onlineIndexRef = useRef(0);

  songsRef.current = songs;
  currentIndexRef.current = currentIndex;
  isShuffleRef.current = isShuffle;
  repeatModeRef.current = repeatMode;
  offlineModeRef.current = offlineMode;

  const initAudioVisualizer = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audioCtxRef.current) return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      const src = ctx.createMediaElementSource(audio);
      src.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceNodeRef.current = src;
      dataArrayRef.current = new Uint8Array(
        new ArrayBuffer(analyser.frequencyBinCount),
      );
    } catch {
      analyserRef.current = null;
    }
  }, []);

  const stopPlaybackUI = useCallback(() => {
    setIsPlaying(false);
    audioRef.current?.pause();
    scWidgetRef.current?.pause();
  }, []);

  const revokeOfflineUrls = useCallback((list: Song[]) => {
    list.forEach((s) => {
      if (!s.isSC && s.src) {
        URL.revokeObjectURL(s.src);
      }
    });
  }, []);

  const trackToSong = useCallback((track: SavedTrack, idx: number): Song => {
    const cleanName = track.name.replace(/\.[^/.]+$/, '');
    return {
      id: `off-${track.id ?? idx}-${Date.now()}`,
      title: cleanSongTitle(cleanName),
      fullTitle: cleanName,
      artist: 'Nhạc offline · 1chai65',
      duration: '--:--',
      durationMs: 0,
      src: URL.createObjectURL(track.blob),
      isSC: false,
      isLoadedMeta: true,
    };
  }, []);

  const loadSongInternal = useCallback(
    (index: number, autoPlay: boolean, listOverride?: Song[]) => {
      const list = listOverride ?? songsRef.current;
      if (!list.length) return;
      const safeIdx = Math.max(0, Math.min(index, list.length - 1));
      const song = list[safeIdx];
      setCurrentIndex(safeIdx);
      currentIndexRef.current = safeIdx;
      setProgressRatio(0);
      setCurrentTimeText('00:00');
      setTotalTimeText(song.duration || '--:--');

      const audio = audioRef.current;
      const widget = scWidgetRef.current;

      if (song.isSC) {
        audio?.pause();
        if (widget && song.scIndex !== undefined) {
          widget.skip(song.scIndex);
          if (autoPlay) {
            widget.play();
            setIsPlaying(true);
          } else {
            widget.pause();
            setIsPlaying(false);
          }
        }
      } else {
        widget?.pause();
        if (audio && song.src) {
          audio.src = song.src;
          if (autoPlay) {
            initAudioVisualizer();
            if (audioCtxRef.current?.state === 'suspended') {
              audioCtxRef.current.resume().catch(() => {});
            }
            setIsPlaying(true);
            audio.play().catch(() => {
              setIsPlaying(false);
            });
          } else {
            setIsPlaying(false);
          }
        }
      }
    },
    [initAudioVisualizer],
  );

  const getRandomIndex = useCallback(() => {
    const len = songsRef.current.length;
    if (len <= 1) return currentIndexRef.current;
    let nextIdx: number;
    do {
      nextIdx = Math.floor(Math.random() * len);
    } while (nextIdx === currentIndexRef.current);
    return nextIdx;
  }, []);

  const playSong = useCallback(() => {
    const list = songsRef.current;
    const song = list[currentIndexRef.current];
    if (!song) return;

    if (song.isSC) {
      scWidgetRef.current?.play();
      setIsPlaying(true);
    } else {
      initAudioVisualizer();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      setIsPlaying(true);
      audioRef.current?.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, [initAudioVisualizer]);

  const pauseSong = useCallback(() => {
    const song = songsRef.current[currentIndexRef.current];
    setIsPlaying(false);
    if (song?.isSC) {
      scWidgetRef.current?.pause();
    } else {
      audioRef.current?.pause();
    }
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) pauseSong();
    else playSong();
  }, [isPlaying, pauseSong, playSong]);

  const prevSong = useCallback(() => {
    const len = songsRef.current.length;
    if (!len) return;
    const prevIdx = isShuffleRef.current
      ? getRandomIndex()
      : (currentIndexRef.current - 1 + len) % len;
    loadSongInternal(prevIdx, true);
  }, [getRandomIndex, loadSongInternal]);

  const nextSong = useCallback(() => {
    const len = songsRef.current.length;
    if (!len) return;
    const nextIdx = isShuffleRef.current
      ? getRandomIndex()
      : (currentIndexRef.current + 1) % len;
    loadSongInternal(nextIdx, true);
  }, [getRandomIndex, loadSongInternal]);

  const handleSongEnded = useCallback(() => {
    const list = songsRef.current;
    const idx = currentIndexRef.current;
    const rep = repeatModeRef.current;
    if (rep === 2) {
      const song = list[idx];
      if (song?.isSC) {
        scWidgetRef.current?.seekTo(0);
        scWidgetRef.current?.play();
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
        playSong();
      }
    } else if (isShuffleRef.current) {
      loadSongInternal(getRandomIndex(), true);
    } else if (idx < list.length - 1) {
      loadSongInternal(idx + 1, true);
    } else if (rep === 1) {
      loadSongInternal(0, true);
    } else {
      pauseSong();
    }
  }, [getRandomIndex, loadSongInternal, pauseSong, playSong]);

  const seekToRatio = useCallback((ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    const song = songsRef.current[currentIndexRef.current];
    if (!song) return;
    setProgressRatio(clamped);

    if (song.isSC) {
      scWidgetRef.current?.getDuration((dur) => {
        if (dur) {
          scWidgetRef.current?.seekTo(dur * clamped);
          setCurrentTimeText(formatClockMs(dur * clamped));
        }
      });
    } else if (audioRef.current && audioRef.current.duration) {
      const target = clamped * audioRef.current.duration;
      audioRef.current.currentTime = target;
      setCurrentTimeText(formatClockMs(target * 1000));
    }
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => !prev);
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => ((prev + 1) % 3) as RepeatMode);
  }, []);

  const enterOffline = useCallback(
    (tracks: SavedTrack[], startIndex: number, autoPlay: boolean) => {
      if (!tracks.length) return;
      stopPlaybackUI();
      if (!offlineModeRef.current) {
        onlineSongsRef.current = songsRef.current;
        onlineIndexRef.current = currentIndexRef.current;
        setOfflineMode(true);
        offlineModeRef.current = true;
      } else {
        revokeOfflineUrls(songsRef.current);
      }
      const mapped = tracks.map(trackToSong);
      setSongs(mapped);
      songsRef.current = mapped;
      loadSongInternal(Math.min(startIndex, mapped.length - 1), autoPlay, mapped);
    },
    [loadSongInternal, revokeOfflineUrls, stopPlaybackUI, trackToSong],
  );

  const goOnline = useCallback(
    (message?: string) => {
      if (!offlineModeRef.current) return;
      stopPlaybackUI();
      revokeOfflineUrls(songsRef.current);
      const restored = onlineSongsRef.current;
      onlineSongsRef.current = [];
      setOfflineMode(false);
      offlineModeRef.current = false;
      setSongs(restored);
      songsRef.current = restored;
      if (restored.length) {
        loadSongInternal(
          Math.min(onlineIndexRef.current, Math.max(restored.length - 1, 0)),
          false,
          restored,
        );
      } else {
        setCurrentIndex(0);
        setProgressRatio(0);
        setCurrentTimeText('00:00');
        setTotalTimeText('--:--');
      }
      if (message) onToast(message);
    },
    [loadSongInternal, onToast, revokeOfflineUrls, stopPlaybackUI],
  );

  const addOfflineFiles = useCallback(
    async (files: FileList | File[]) => {
      const arr = Array.from(files);
      if (!arr.length) return;
      const newItems = arr.map((file) => ({ name: file.name, blob: file }));
      const firstNewIndex = savedTracks.length;
      let saved = true;
      let nextTracks: SavedTrack[];

      try {
        await dbAddTracks(newItems);
        nextTracks = await dbGetAllTracks();
      } catch {
        saved = false;
        nextTracks = savedTracks.concat(
          newItems.map((it, i) => ({ id: `tmp-${Date.now()}-${i}`, ...it })),
        );
      }

      setSavedTracks(nextTracks);
      enterOffline(nextTracks, firstNewIndex, true);
      onToast(
        saved
          ? `Đã lưu ${arr.length} bài · tổng ${nextTracks.length} bài offline`
          : 'Không lưu được bộ nhớ, chỉ phát phiên này',
      );
    },
    [enterOffline, onToast, savedTracks],
  );

  const clearOfflineTracks = useCallback(async () => {
    try {
      await dbClearTracks();
    } catch {
      // ignore
    }
    setSavedTracks([]);
    goOnline();
    onToast('Đã xóa nhạc offline đã lưu');
  }, [goOnline, onToast]);

  const switchToOfflineSaved = useCallback(() => {
    if (!savedTracks.length) return false;
    enterOffline(savedTracks, 0, true);
    onToast(`Đã mở ${savedTracks.length} bài offline`);
    return true;
  }, [enterOffline, onToast, savedTracks]);

  const switchToOnline = useCallback(() => {
    if (!offlineModeRef.current) {
      onToast('Đang nghe nhạc online');
      return;
    }
    goOnline('Đã chuyển sang nhạc online');
  }, [goOnline, onToast]);

  const playFromSource = useCallback(
    (source: 'online' | 'offline', index: number) => {
      if (source === 'offline') {
        if (!savedTracks.length) return;
        enterOffline(savedTracks, index, true);
      } else {
        if (offlineModeRef.current) {
          stopPlaybackUI();
          revokeOfflineUrls(songsRef.current);
          const restored = onlineSongsRef.current.length
            ? onlineSongsRef.current
            : onlineLibrary;
          onlineSongsRef.current = [];
          setOfflineMode(false);
          offlineModeRef.current = false;
          setSongs(restored);
          songsRef.current = restored;
          if (restored.length) {
            loadSongInternal(index, true, restored);
          }
        } else {
          loadSongInternal(index, true);
        }
      }
    },
    [
      enterOffline,
      loadSongInternal,
      onlineLibrary,
      revokeOfflineUrls,
      savedTracks,
      stopPlaybackUI,
    ],
  );

  // Load saved offline tracks from IndexedDB on mount
  useEffect(() => {
    let alive = true;
    dbGetAllTracks()
      .then((list) => {
        if (!alive) return;
        setSavedTracks(list);
        if (navigator.storage?.persist) {
          navigator.storage.persist().catch(() => {});
        }
      })
      .catch(() => {
        if (alive) setSavedTracks([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Wire SoundCloud Widget API
  useEffect(() => {
    let syncTimer: ReturnType<typeof setInterval> | null = null;
    let initPoll: ReturnType<typeof setInterval> | null = null;
    let disposed = false;

    const syncSoundCloudMetadata = () => {
      const widget = scWidgetRef.current;
      if (!widget || offlineModeRef.current) return;
      widget.getSounds((scSounds: SCWidgetSound[]) => {
        if (disposed || !scSounds?.length || offlineModeRef.current) return;
        let updated = false;
        const nextSongs = songsRef.current.map((song, idx) => {
          const s = scSounds[idx];
          if (song.isSC && s?.title && !song.isLoadedMeta) {
            updated = true;
            const durText = formatMs(s.duration);
            if (idx === currentIndexRef.current) {
              setTotalTimeText(durText);
            }
            return {
              ...song,
              title: cleanSongTitle(s.title),
              fullTitle: s.title,
              artist: s.user?.username ?? '',
              duration: durText,
              durationMs: s.duration ?? 0,
              isLoadedMeta: true,
            };
          }
          return song;
        });
        if (updated) {
          setSongs(nextSongs);
          setOnlineLibrary(nextSongs);
          songsRef.current = nextSongs;
        }
      });
    };

    const bindWidget = () => {
      const iframe = scIframeRef.current;
      if (!iframe || !window.SC?.Widget || scWidgetRef.current) return false;
      const widget = window.SC.Widget(iframe);
      scWidgetRef.current = widget;
      const E = window.SC.Widget.Events;

      widget.bind(E.READY, () => {
        if (disposed) return;
        widget.getSounds((scSounds: SCWidgetSound[]) => {
          if (disposed) return;
          if (scSounds && scSounds.length > 0) {
            const list: Song[] = scSounds.map((s, idx) => {
              const hasTitle = Boolean(s.title);
              return {
                id: `sc-${idx}`,
                title: hasTitle ? cleanSongTitle(s.title!) : `ĐANG TẢI BÀI ${idx + 1}...`,
                fullTitle: hasTitle ? s.title! : `Bài hát ${idx + 1}`,
                artist: s.user?.username ?? '',
                duration: formatMs(s.duration),
                durationMs: s.duration ?? 0,
                isSC: true,
                scIndex: idx,
                isLoadedMeta: hasTitle,
              };
            });
            setScStatus('ready');
            setOnlineLibrary(list);
            if (offlineModeRef.current) {
              onlineSongsRef.current = list;
            } else {
              setSongs(list);
              songsRef.current = list;
              loadSongInternal(0, false, list);
            }

            let retries = 0;
            syncTimer = setInterval(() => {
              syncSoundCloudMetadata();
              retries += 1;
              const allDone = (offlineModeRef.current
                ? onlineSongsRef.current
                : songsRef.current
              ).every((item) => !item.isSC || item.isLoadedMeta);
              if (allDone || retries >= 10) {
                if (syncTimer) clearInterval(syncTimer);
              }
            }, 2500);
          } else {
            widget.getCurrentSound((s: SCWidgetSound | null) => {
              if (disposed) return;
              if (!s) {
                setScStatus('error');
                return;
              }
              const list: Song[] = [
                {
                  id: 'sc-0',
                  title: cleanSongTitle(s.title ?? ''),
                  fullTitle: s.title ?? '',
                  artist: s.user?.username ?? '',
                  duration: formatMs(s.duration),
                  durationMs: s.duration ?? 0,
                  isSC: true,
                  scIndex: 0,
                  isLoadedMeta: true,
                },
              ];
              setScStatus('ready');
              setOnlineLibrary(list);
              if (offlineModeRef.current) {
                onlineSongsRef.current = list;
              } else {
                setSongs(list);
                songsRef.current = list;
                loadSongInternal(0, false, list);
              }
            });
          }
        });
      });

      widget.bind(E.PLAY_PROGRESS, (raw?: unknown) => {
        const data = raw as SCWidgetProgress | undefined;
        const song = songsRef.current[currentIndexRef.current];
        if (!song?.isSC || !data) return;
        if (typeof data.relativePosition === 'number') {
          setProgressRatio(data.relativePosition);
        }
        if (typeof data.currentPosition === 'number') {
          setCurrentTimeText(formatClockMs(data.currentPosition));
        }
      });

      widget.bind(E.PLAY, () => {
        const song = songsRef.current[currentIndexRef.current];
        if (!song?.isSC) return;
        setIsPlaying(true);
        widget.getCurrentSound((sound: SCWidgetSound | null) => {
          if (!sound?.title) return;
          const idx = currentIndexRef.current;
          const durText = formatMs(sound.duration);
          setSongs((prev) => {
            const copy = prev.slice();
            if (copy[idx]?.isSC) {
              copy[idx] = {
                ...copy[idx],
                title: cleanSongTitle(sound.title!),
                fullTitle: sound.title!,
                artist: sound.user?.username ?? '',
                duration: durText,
                durationMs: sound.duration ?? 0,
                isLoadedMeta: true,
              };
            }
            songsRef.current = copy;
            return copy;
          });
          setTotalTimeText(durText);
        });
        syncSoundCloudMetadata();
      });

      widget.bind(E.PAUSE, () => {
        const song = songsRef.current[currentIndexRef.current];
        if (song?.isSC) setIsPlaying(false);
      });

      widget.bind(E.FINISH, () => {
        const song = songsRef.current[currentIndexRef.current];
        if (song?.isSC) handleSongEnded();
      });

      return true;
    };

    if (!bindWidget()) {
      let tries = 0;
      initPoll = setInterval(() => {
        tries += 1;
        if (bindWidget() || tries > 30) {
          if (initPoll) clearInterval(initPoll);
          if (tries > 30 && !scWidgetRef.current) setScStatus('error');
        }
      }, 300);
    }

    return () => {
      disposed = true;
      if (syncTimer) clearInterval(syncTimer);
      if (initPoll) clearInterval(initPoll);
    };
  }, [handleSongEnded, loadSongInternal]);

  // Wire HTMLAudioElement events for offline playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      if (!audio.duration) return;
      setProgressRatio(audio.currentTime / audio.duration);
      setCurrentTimeText(formatClockMs(audio.currentTime * 1000));
    };

    const onLoadedMeta = () => {
      if (!audio.duration || Number.isNaN(audio.duration)) return;
      const formatted = formatClockMs(audio.duration * 1000);
      setTotalTimeText(formatted);
      const idx = currentIndexRef.current;
      setSongs((prev) => {
        if (!prev[idx]) return prev;
        const copy = prev.slice();
        copy[idx] = { ...copy[idx], duration: formatted, durationMs: audio.duration * 1000 };
        songsRef.current = copy;
        return copy;
      });
    };

    const onEnded = () => handleSongEnded();

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('ended', onEnded);
    };
  }, [handleSongEnded]);

  // Keep onlineLibrary snapshot synced whenever viewing Online playlist
  useEffect(() => {
    if (!offlineMode && songs.length > 0) {
      setOnlineLibrary(songs);
    }
  }, [offlineMode, songs]);

  // Media Session API for smartwatch physical/hardware buttons & Bluetooth controls
  const currentSong = songs[currentIndex] ?? null;
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentSong) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentSong.title,
        artist: currentSong.artist || '1chai65',
        album: offlineMode ? 'Nhạc Offline' : '1chai65 SoundCloud',
      });
      navigator.mediaSession.setActionHandler('play', playSong);
      navigator.mediaSession.setActionHandler('pause', pauseSong);
      navigator.mediaSession.setActionHandler('previoustrack', prevSong);
      navigator.mediaSession.setActionHandler('nexttrack', nextSong);
    } catch {
      // ignore if unsupported
    }
  }, [currentSong, nextSong, offlineMode, pauseSong, playSong, prevSong]);

  // Hardware media keys & watch/TV remote shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input,textarea') || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      const k = e.key;
      const c = e.keyCode;
      if (k === 'MediaPlayPause' || c === 179 || c === 10252) togglePlay();
      else if (k === 'MediaPlay' || c === 415) {
        if (!isPlaying) playSong();
      } else if (k === 'MediaPause' || c === 19) {
        if (isPlaying) pauseSong();
      } else if (k === 'MediaTrackNext' || c === 176 || c === 417) nextSong();
      else if (k === 'MediaTrackPrevious' || c === 177 || c === 412) prevSong();
      else if (k === ' ' && !target?.closest('button,a,[tabindex]')) togglePlay();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPlaying, nextSong, pauseSong, playSong, prevSong, togglePlay]);

  const modeLabel = (() => {
    const labels: string[] = [];
    if (isShuffle) labels.push('Ngẫu nhiên');
    if (repeatMode === 1) labels.push('Lặp tất cả');
    if (repeatMode === 2) labels.push('Lặp 1 bài');
    return labels.length ? labels.join(' · ') : 'Tuần tự';
  })();

  return {
    scIframeRef,
    audioRef,
    analyserRef,
    dataArrayRef,
    songs,
    currentSong,
    currentIndex,
    isPlaying,
    isShuffle,
    repeatMode,
    waveTheme,
    progressRatio,
    currentTimeText,
    totalTimeText,
    scStatus,
    offlineMode,
    savedTracks,
    onlineLibrary,
    modeLabel,
    setWaveTheme,
    loadSong: (idx: number, autoPlay = true) => loadSongInternal(idx, autoPlay),
    playFromSource,
    togglePlay,
    playSong,
    pauseSong,
    prevSong,
    nextSong,
    seekToRatio,
    toggleShuffle,
    cycleRepeat,
    addOfflineFiles,
    clearOfflineTracks,
    switchToOfflineSaved,
    switchToOnline,
  };
}
