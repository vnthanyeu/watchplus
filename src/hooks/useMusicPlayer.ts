import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccentColor,
  BgEffect,
  EqPreset,
  PlaybackSpeed,
  RepeatMode,
  SCWidgetInstance,
  SCWidgetProgress,
  SCWidgetSound,
  SavedTrack,
  SleepTimerMinutes,
  Song,
  WaveTheme,
} from '../types/music';
import {
  cleanSongTitle,
  dbAddTracks,
  dbClearTracks,
  dbDeleteTrack,
  dbGetAllTracks,
  formatClockMs,
  formatMs,
} from '../utils/musicUtils';
import {
  extractId3CoverUrl,
  upgradeSoundCloudArt,
} from '../utils/lyricsAndArt';
import {
  stopNativeMediaService,
  syncNativeMediaState,
} from '../utils/androidPermissions';

const STORAGE_KEYS = {
  volume: 'chai65-volume',
  eq: 'chai65-eq',
  speed: 'chai65-speed',
  bgEffect: 'chai65-bg-effect',
  accent: 'chai65-accent',
  favorites: 'chai65-favorites',
} as const;

const EQ_CONFIG: Record<
  EqPreset,
  { bass: number; mid: number; treble: number; preGain: number; label: string }
> = {
  flat: { bass: 0, mid: 0, treble: 0, preGain: 1, label: 'Mặc định' },
  bass: { bass: 10, mid: -2, treble: 2, preGain: 0.78, label: 'Tăng Bass' },
  vocal: { bass: -3, mid: 7, treble: 4, preGain: 0.82, label: 'Vocal' },
  chill: { bass: 5, mid: -2, treble: -6, preGain: 0.84, label: 'Chill' },
};

function readInitialVolume(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.volume);
    if (raw === null) return 100;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(100, Math.round(parsed)));
    }
  } catch {
    // ignore storage errors
  }
  return 100;
}

function readInitialEq(): EqPreset {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.eq);
    if (raw === 'flat' || raw === 'bass' || raw === 'vocal' || raw === 'chill') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'flat';
}

function readInitialSpeed(): PlaybackSpeed {
  try {
    const raw = Number(localStorage.getItem(STORAGE_KEYS.speed));
    if (raw === 0.75 || raw === 1 || raw === 1.25) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 1;
}

function readInitialBgEffect(): BgEffect {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.bgEffect);
    if (
      raw === 'off' ||
      raw === 'rain' ||
      raw === 'fireflies' ||
      raw === 'aurora' ||
      raw === 'butterflies'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'off';
}

function readInitialAccent(): AccentColor {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.accent);
    if (raw === 'pink' || raw === 'cyan' || raw === 'amber' || raw === 'purple') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'pink';
}

function readInitialFavorites(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.favorites);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string' && x.length > 0);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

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
  const preGainRef = useRef<GainNode | null>(null);
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const midFilterRef = useRef<BiquadFilterNode | null>(null);
  const trebleFilterRef = useRef<BiquadFilterNode | null>(null);

  const [songs, setSongs] = useState<Song[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(0);
  const [waveTheme, setWaveThemeState] = useState<WaveTheme>('pink');
  const [bgEffect, setBgEffectState] = useState<BgEffect>(readInitialBgEffect);
  const [accentColor, setAccentColorState] = useState<AccentColor>(readInitialAccent);
  const [volume, setVolumeState] = useState<number>(readInitialVolume);
  const [eqPreset, setEqPresetState] = useState<EqPreset>(readInitialEq);
  const [playbackRate, setPlaybackRateState] = useState<PlaybackSpeed>(readInitialSpeed);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<SleepTimerMinutes>(0);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number>(0);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(readInitialFavorites);
  const sleepEndRef = useRef<number | null>(null);

  const setWaveTheme = useCallback((theme: WaveTheme) => {
    setWaveThemeState(theme);
    if (theme === 'pink' || theme === 'cyan') {
      setAccentColorState(theme);
      try {
        localStorage.setItem(STORAGE_KEYS.accent, theme);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const setBgEffect = useCallback((effect: BgEffect) => {
    setBgEffectState(effect);
    try {
      localStorage.setItem(STORAGE_KEYS.bgEffect, effect);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setAccentColor = useCallback((color: AccentColor) => {
    setAccentColorState(color);
    try {
      localStorage.setItem(STORAGE_KEYS.accent, color);
    } catch {
      // ignore storage errors
    }
    setWaveThemeState((prev) =>
      prev === 'white' || prev === 'rainbow' ? (color === 'cyan' ? 'cyan' : 'pink') : prev,
    );
  }, []);
  const [progressRatio, setProgressRatio] = useState(0);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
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
  const volumeRef = useRef(volume);
  const eqPresetRef = useRef(eqPreset);
  const playbackRateRef = useRef(playbackRate);
  const currentTimeMsRef = useRef(currentTimeMs);
  const lastNativeSyncAtRef = useRef(0);
  const lastNativeKeyRef = useRef('');

  songsRef.current = songs;
  currentIndexRef.current = currentIndex;
  isShuffleRef.current = isShuffle;
  repeatModeRef.current = repeatMode;
  offlineModeRef.current = offlineMode;
  volumeRef.current = volume;
  eqPresetRef.current = eqPreset;
  playbackRateRef.current = playbackRate;
  currentTimeMsRef.current = currentTimeMs;

  const applyEqGains = useCallback((preset: EqPreset) => {
    const g = EQ_CONFIG[preset];
    const ctx = audioCtxRef.current;
    const setParam = (param: AudioParam | undefined, target: number) => {
      if (!param) return;
      try {
        if (ctx && ctx.state === 'running') {
          param.setTargetAtTime(target, ctx.currentTime, 0.03);
        } else {
          param.value = target;
        }
      } catch {
        param.value = target;
      }
    };
    setParam(preGainRef.current?.gain, g.preGain);
    setParam(bassFilterRef.current?.gain, g.bass);
    setParam(midFilterRef.current?.gain, g.mid);
    setParam(trebleFilterRef.current?.gain, g.treble);
  }, []);

  const applyAudioElementSettings = useCallback((audio: HTMLAudioElement | null) => {
    if (!audio) return;
    audio.volume = Math.max(0, Math.min(1, volumeRef.current / 100));
    audio.defaultPlaybackRate = playbackRateRef.current;
    audio.playbackRate = playbackRateRef.current;
    const pitchAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    if ('preservesPitch' in pitchAudio) pitchAudio.preservesPitch = true;
    if ('webkitPreservesPitch' in pitchAudio) pitchAudio.webkitPreservesPitch = true;
    if ('mozPreservesPitch' in pitchAudio) pitchAudio.mozPreservesPitch = true;
  }, []);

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

      const preGain = ctx.createGain();
      preGain.gain.value = EQ_CONFIG[eqPresetRef.current].preGain;

      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 160;

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1400;
      mid.Q.value = 1.0;

      const treble = ctx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 6000;

      src.connect(preGain);
      preGain.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      treble.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceNodeRef.current = src;
      preGainRef.current = preGain;
      bassFilterRef.current = bass;
      midFilterRef.current = mid;
      trebleFilterRef.current = treble;
      applyEqGains(eqPresetRef.current);
      dataArrayRef.current = new Uint8Array(
        new ArrayBuffer(analyser.frequencyBinCount),
      );
    } catch {
      analyserRef.current = null;
    }
  }, [applyEqGains]);

  const setVolume = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
    setVolumeState(clamped);
    volumeRef.current = clamped;
    try {
      localStorage.setItem(STORAGE_KEYS.volume, String(clamped));
    } catch {
      // ignore storage errors
    }
    if (audioRef.current) {
      audioRef.current.volume = clamped / 100;
    }
    scWidgetRef.current?.setVolume?.(clamped);
  }, []);

  const setEqPreset = useCallback(
    (preset: EqPreset) => {
      setEqPresetState(preset);
      eqPresetRef.current = preset;
      try {
        localStorage.setItem(STORAGE_KEYS.eq, preset);
      } catch {
        // ignore storage errors
      }
      const cur = songsRef.current[currentIndexRef.current];
      const isOnlineSC = cur ? cur.isSC : !offlineModeRef.current;
      if (isOnlineSC) {
        applyEqGains(preset);
        onToast('EQ chỉ áp dụng khi phát nhạc Offline (MP3)');
        return;
      }
      initAudioVisualizer();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      applyEqGains(preset);
      onToast(`EQ: ${EQ_CONFIG[preset].label}`);
    },
    [applyEqGains, initAudioVisualizer, onToast],
  );

  const setPlaybackRate = useCallback(
    (rate: PlaybackSpeed) => {
      setPlaybackRateState(rate);
      playbackRateRef.current = rate;
      try {
        localStorage.setItem(STORAGE_KEYS.speed, String(rate));
      } catch {
        // ignore storage errors
      }
      applyAudioElementSettings(audioRef.current);
      const cur = songsRef.current[currentIndexRef.current];
      const isOnlineSC = cur ? cur.isSC : !offlineModeRef.current;
      if (isOnlineSC) {
        onToast('Tốc độ phát chỉ áp dụng khi phát nhạc Offline (MP3)');
        return;
      }
      onToast(`Tốc độ phát: ${rate === 1 ? '1.0' : rate}x`);
    },
    [applyAudioElementSettings, onToast],
  );

  const stopPlaybackUI = useCallback(() => {
    setIsPlaying(false);
    audioRef.current?.pause();
    scWidgetRef.current?.pause();
  }, []);

  const revokeOfflineUrls = useCallback((list: Song[]) => {
    list.forEach((s) => {
      if (!s.isSC) {
        if (s.src?.startsWith('blob:')) URL.revokeObjectURL(s.src);
        if (s.artworkUrl?.startsWith('blob:')) URL.revokeObjectURL(s.artworkUrl);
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
      setCurrentTimeMs(0);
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
          applyAudioElementSettings(audio);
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
    [applyAudioElementSettings, initAudioVisualizer],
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
      applyEqGains(eqPresetRef.current);
      applyAudioElementSettings(audioRef.current);
      setIsPlaying(true);
      audioRef.current?.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, [applyAudioElementSettings, applyEqGains, initAudioVisualizer]);

  const pauseSong = useCallback(() => {
    const song = songsRef.current[currentIndexRef.current];
    setIsPlaying(false);
    if (song?.isSC) {
      scWidgetRef.current?.pause();
    } else {
      audioRef.current?.pause();
    }
  }, []);

  const setSleepTimer = useCallback(
    (minutes: SleepTimerMinutes) => {
      if (minutes === 0) {
        sleepEndRef.current = null;
        setSleepTimerMinutes(0);
        setSleepRemainingSec(0);
        onToast('Đã tắt hẹn giờ tắt nhạc');
        return;
      }
      sleepEndRef.current = Date.now() + minutes * 60 * 1000;
      setSleepTimerMinutes(minutes);
      setSleepRemainingSec(minutes * 60);
      onToast(`Hẹn giờ tắt nhạc sau ${minutes} phút`);
    },
    [onToast],
  );

  // Real-time wall-clock countdown for Sleep Timer
  useEffect(() => {
    if (sleepTimerMinutes === 0) return;
    const tick = () => {
      const end = sleepEndRef.current;
      if (!end) return;
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSleepRemainingSec(left);
      if (left <= 0) {
        sleepEndRef.current = null;
        setSleepTimerMinutes(0);
        setSleepRemainingSec(0);
        pauseSong();
        onToast('Đã tự động tắt nhạc (Hẹn giờ)');
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [onToast, pauseSong, sleepTimerMinutes]);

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
          const targetMs = dur * clamped;
          scWidgetRef.current?.seekTo(targetMs);
          setCurrentTimeMs(targetMs);
          setCurrentTimeText(formatClockMs(targetMs));
        }
      });
    } else if (audioRef.current && audioRef.current.duration) {
      const target = clamped * audioRef.current.duration;
      audioRef.current.currentTime = target;
      setCurrentTimeMs(target * 1000);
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

      // Extract real embedded ID3v2 album cover art asynchronously (non-blocking)
      tracks.forEach((track, idx) => {
        const targetId = mapped[idx].id;
        extractId3CoverUrl(track.blob).then((artUrl) => {
          if (!artUrl) return;
          if (!offlineModeRef.current) {
            URL.revokeObjectURL(artUrl);
            return;
          }
          setSongs((prev) => {
            const matchIdx = prev.findIndex((item) => item.id === targetId);
            if (matchIdx === -1) {
              URL.revokeObjectURL(artUrl);
              return prev;
            }
            const copy = prev.slice();
            copy[matchIdx] = { ...copy[matchIdx], artworkUrl: artUrl };
            songsRef.current = copy;
            return copy;
          });
        });
      });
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

  const addExternalLinkTrack = useCallback(
    (url: string, title?: string) => {
      const fallbackName = (() => {
        try {
          const u = new URL(url);
          const last = u.pathname.split('/').filter(Boolean).pop() || 'Link nhạc online';
          return decodeURIComponent(last).replace(/\.[^/.]+$/, '');
        } catch {
          return 'Link nhạc online';
        }
      })();
      const cleanName = (title?.trim() || fallbackName).slice(0, 80);
      const newSong: Song = {
        id: `link-${Date.now()}`,
        title: cleanSongTitle(cleanName),
        fullTitle: cleanName,
        artist: 'Đồng bộ QR · Online',
        duration: '--:--',
        durationMs: 0,
        src: url,
        isSC: false,
        isLoadedMeta: true,
      };
      const base = songsRef.current;
      const nextList = [...base, newSong];
      setSongs(nextList);
      songsRef.current = nextList;
      loadSongInternal(nextList.length - 1, true, nextList);
      onToast(`Đang phát: ${newSong.title}`);
    },
    [loadSongInternal, onToast],
  );

  const toggleFavorite = useCallback((key: string) => {
    const norm = key.trim().toLowerCase();
    if (!norm) return;
    setFavoriteIds((prev) => {
      const exists = prev.includes(norm);
      const next = exists ? prev.filter((item) => item !== norm) : [...prev, norm];
      try {
        localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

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

  const removeSongAt = useCallback(
    async (index: number) => {
      const list = songsRef.current;
      if (index < 0 || index >= list.length) return;
      const target = list[index];

      if (offlineModeRef.current) {
        const savedTarget = savedTracks[index];
        if (savedTarget?.id !== undefined) {
          try {
            await dbDeleteTrack(savedTarget.id);
          } catch {
            // ignore IndexedDB delete errors
          }
        }
        const nextSaved = savedTracks.filter((_, i) => i !== index);
        setSavedTracks(nextSaved);
        if (target?.src) URL.revokeObjectURL(target.src);

        const nextSongs = list.filter((_, i) => i !== index);
        setSongs(nextSongs);
        songsRef.current = nextSongs;

        if (nextSongs.length === 0) {
          stopPlaybackUI();
          goOnline('Đã xóa bài cuối, chuyển về Online');
          return;
        }
        if (index === currentIndexRef.current) {
          const nextIdx = Math.min(index, nextSongs.length - 1);
          loadSongInternal(nextIdx, isPlaying, nextSongs);
        } else if (index < currentIndexRef.current) {
          const shifted = currentIndexRef.current - 1;
          setCurrentIndex(shifted);
          currentIndexRef.current = shifted;
        }
        onToast(`Đã xóa "${target.title}"`);
        return;
      }

      const nextSongs = list.filter((_, i) => i !== index);
      setSongs(nextSongs);
      songsRef.current = nextSongs;
      setOnlineLibrary(nextSongs);

      if (nextSongs.length === 0) {
        stopPlaybackUI();
        setCurrentIndex(0);
        currentIndexRef.current = 0;
        setProgressRatio(0);
        setCurrentTimeText('00:00');
        setTotalTimeText('--:--');
      } else if (index === currentIndexRef.current) {
        const nextIdx = Math.min(index, nextSongs.length - 1);
        loadSongInternal(nextIdx, isPlaying, nextSongs);
      } else if (index < currentIndexRef.current) {
        const shifted = currentIndexRef.current - 1;
        setCurrentIndex(shifted);
        currentIndexRef.current = shifted;
      }
      onToast(`Đã xóa "${target.title}"`);
    },
    [goOnline, isPlaying, loadSongInternal, onToast, savedTracks, stopPlaybackUI],
  );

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
          if (song.isSC && s && (s.title || s.artwork_url || s.user?.avatar_url)) {
            const nextArt =
              upgradeSoundCloudArt(s.artwork_url) ??
              upgradeSoundCloudArt(s.user?.avatar_url) ??
              song.artworkUrl;
            const needsMeta = Boolean(s.title) && !song.isLoadedMeta;
            const needsArt = Boolean(nextArt) && nextArt !== song.artworkUrl;
            if (needsMeta || needsArt) {
              updated = true;
              const durText = s.duration ? formatMs(s.duration) : song.duration;
              if (needsMeta && idx === currentIndexRef.current) {
                setTotalTimeText(durText);
              }
              return {
                ...song,
                ...(s.title
                  ? {
                      title: cleanSongTitle(s.title),
                      fullTitle: s.title,
                      artist: s.user?.username ?? song.artist,
                      duration: durText,
                      durationMs: s.duration ?? song.durationMs,
                      isLoadedMeta: true,
                    }
                  : {}),
                artworkUrl: nextArt,
              };
            }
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
        widget.setVolume?.(volumeRef.current);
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
                artworkUrl:
                  upgradeSoundCloudArt(s.artwork_url) ??
                  upgradeSoundCloudArt(s.user?.avatar_url),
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
              ).every((item) => !item.isSC || (item.isLoadedMeta && Boolean(item.artworkUrl)));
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
                  artworkUrl:
                    upgradeSoundCloudArt(s.artwork_url) ??
                    upgradeSoundCloudArt(s.user?.avatar_url),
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
          setCurrentTimeMs(data.currentPosition);
          setCurrentTimeText(formatClockMs(data.currentPosition));
        }
      });

      widget.bind(E.PLAY, () => {
        const song = songsRef.current[currentIndexRef.current];
        if (!song?.isSC) return;
        widget.setVolume?.(volumeRef.current);
        setIsPlaying(true);
        widget.getCurrentSound((sound: SCWidgetSound | null) => {
          if (!sound?.title && !sound?.artwork_url) return;
          const idx = currentIndexRef.current;
          const durText = sound.duration ? formatMs(sound.duration) : '--:--';
          const artUrl =
            upgradeSoundCloudArt(sound.artwork_url) ??
            upgradeSoundCloudArt(sound.user?.avatar_url);
          setSongs((prev) => {
            const copy = prev.slice();
            if (copy[idx]?.isSC) {
              copy[idx] = {
                ...copy[idx],
                ...(sound.title
                  ? {
                      title: cleanSongTitle(sound.title),
                      fullTitle: sound.title,
                      artist: sound.user?.username ?? copy[idx].artist,
                      duration: durText,
                      durationMs: sound.duration ?? copy[idx].durationMs,
                      isLoadedMeta: true,
                    }
                  : {}),
                artworkUrl: artUrl ?? copy[idx].artworkUrl,
              };
            }
            songsRef.current = copy;
            return copy;
          });
          if (sound.duration) setTotalTimeText(durText);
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
      const ms = audio.currentTime * 1000;
      setProgressRatio(audio.currentTime / audio.duration);
      setCurrentTimeMs(ms);
      setCurrentTimeText(formatClockMs(ms));
    };

    const onLoadedMeta = () => {
      applyAudioElementSettings(audio);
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

    const onPlay = () => {
      applyAudioElementSettings(audio);
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      applyEqGains(eqPresetRef.current);
    };

    const onEnded = () => handleSongEnded();

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('ended', onEnded);
    };
  }, [applyAudioElementSettings, applyEqGains, handleSongEnded]);

  // Keep onlineLibrary snapshot synced whenever viewing Online playlist
  useEffect(() => {
    if (!offlineMode && songs.length > 0) {
      setOnlineLibrary(songs);
    }
  }, [offlineMode, songs]);

  // Media Session API + Native Android Foreground Service sync for Lock Screen & Bluetooth watches
  const currentSong = songs[currentIndex] ?? null;
  const mediaHandlersRef = useRef({
    playSong,
    pauseSong,
    togglePlay,
    prevSong,
    nextSong,
    seekToRatio,
  });
  mediaHandlersRef.current = {
    playSong,
    pauseSong,
    togglePlay,
    prevSong,
    nextSong,
    seekToRatio,
  };

  useEffect(() => {
    const onNativeMediaAction = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: string; positionMs?: number }>).detail;
      if (!detail?.action) return;
      const h = mediaHandlersRef.current;
      const cur = songsRef.current[currentIndexRef.current];
      switch (detail.action) {
        case 'play':
          h.playSong();
          break;
        case 'pause':
        case 'stop':
          h.pauseSong();
          break;
        case 'toggle':
          h.togglePlay();
          break;
        case 'prev':
          h.prevSong();
          break;
        case 'next':
          h.nextSong();
          break;
        case 'seek':
          if (typeof detail.positionMs === 'number' && cur?.durationMs && cur.durationMs > 0) {
            h.seekToRatio(Math.max(0, Math.min(1, detail.positionMs / cur.durationMs)));
          }
          break;
        default:
          break;
      }
    };
    window.addEventListener('watch-media-action', onNativeMediaAction);
    return () => {
      window.removeEventListener('watch-media-action', onNativeMediaAction);
      stopNativeMediaService();
    };
  }, []);

  useEffect(() => {
    if (!currentSong) return;

    const albumText = offlineMode ? 'Nhạc Offline · 1chai65' : '1chai65 SoundCloud';
    const artistText = currentSong.artist || '1chai65';
    const safeDurationSec =
      currentSong.durationMs && currentSong.durationMs > 0
        ? currentSong.durationMs / 1000
        : 0;
    const safePositionSec =
      safeDurationSec > 0
        ? Math.max(0, Math.min(safeDurationSec, currentTimeMsRef.current / 1000))
        : 0;

    if ('mediaSession' in navigator) {
      try {
        const artwork = currentSong.artworkUrl
          ? [{ src: currentSong.artworkUrl, sizes: '500x500', type: 'image/jpeg' }]
          : undefined;
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentSong.title,
          artist: artistText,
          album: albumText,
          ...(artwork ? { artwork } : {}),
        });
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
        if (safeDurationSec > 0 && 'setPositionState' in navigator.mediaSession) {
          navigator.mediaSession.setPositionState({
            duration: safeDurationSec,
            playbackRate: currentSong.isSC ? 1 : playbackRate,
            position: safePositionSec,
          });
        }
        navigator.mediaSession.setActionHandler('play', () => mediaHandlersRef.current.playSong());
        navigator.mediaSession.setActionHandler('pause', () => mediaHandlersRef.current.pauseSong());
        navigator.mediaSession.setActionHandler('stop', () => mediaHandlersRef.current.pauseSong());
        navigator.mediaSession.setActionHandler('previoustrack', () =>
          mediaHandlersRef.current.prevSong(),
        );
        navigator.mediaSession.setActionHandler('nexttrack', () =>
          mediaHandlersRef.current.nextSong(),
        );
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          const cur = songsRef.current[currentIndexRef.current];
          if (typeof details.seekTime === 'number' && cur?.durationMs && cur.durationMs > 0) {
            mediaHandlersRef.current.seekToRatio(
              Math.max(0, Math.min(1, (details.seekTime * 1000) / cur.durationMs)),
            );
          }
        });
        navigator.mediaSession.setActionHandler('seekbackward', (details) => {
          const cur = songsRef.current[currentIndexRef.current];
          if (cur?.durationMs && cur.durationMs > 0) {
            const offset = (details.seekOffset ?? 10) * 1000;
            const target = Math.max(0, currentTimeMsRef.current - offset);
            mediaHandlersRef.current.seekToRatio(target / cur.durationMs);
          }
        });
        navigator.mediaSession.setActionHandler('seekforward', (details) => {
          const cur = songsRef.current[currentIndexRef.current];
          if (cur?.durationMs && cur.durationMs > 0) {
            const offset = (details.seekOffset ?? 10) * 1000;
            const target = Math.min(cur.durationMs, currentTimeMsRef.current + offset);
            mediaHandlersRef.current.seekToRatio(target / cur.durationMs);
          }
        });
      } catch {
        // ignore if unsupported
      }
    }

    // Immediate native sync when track, artwork, or play/pause state changes
    const stateKey = `${currentSong.id}|${currentSong.title}|${currentSong.artworkUrl || ''}|${isPlaying ? 1 : 0}|${Math.round(currentSong.durationMs || 0)}`;
    if (stateKey !== lastNativeKeyRef.current) {
      lastNativeKeyRef.current = stateKey;
      lastNativeSyncAtRef.current = Date.now();
      syncNativeMediaState({
        title: currentSong.title,
        artist: artistText,
        album: albumText,
        artworkUrl: currentSong.artworkUrl?.startsWith('http')
          ? currentSong.artworkUrl
          : undefined,
        isPlaying,
        positionMs: Math.round(currentTimeMsRef.current),
        durationMs: Math.round(currentSong.durationMs || 0),
      });
    }
  }, [currentSong, isPlaying, offlineMode, playbackRate]);

  // Periodic throttled position sync (~4s) to keep lock-screen & Bluetooth seekbar smooth
  useEffect(() => {
    if (!currentSong) return;
    const now = Date.now();
    if (now - lastNativeSyncAtRef.current < 4000) return;
    lastNativeSyncAtRef.current = now;

    if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
      const durSec = currentSong.durationMs > 0 ? currentSong.durationMs / 1000 : 0;
      if (durSec > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: durSec,
            playbackRate: currentSong.isSC ? 1 : playbackRate,
            position: Math.max(0, Math.min(durSec, currentTimeMs / 1000)),
          });
        } catch {
          // ignore
        }
      }
    }

    syncNativeMediaState({
      title: currentSong.title,
      artist: currentSong.artist || '1chai65',
      album: offlineMode ? 'Nhạc Offline · 1chai65' : '1chai65 SoundCloud',
      artworkUrl: currentSong.artworkUrl?.startsWith('http')
        ? currentSong.artworkUrl
        : undefined,
      isPlaying,
      positionMs: Math.round(currentTimeMs),
      durationMs: Math.round(currentSong.durationMs || 0),
    });
  }, [currentSong, currentTimeMs, isPlaying, offlineMode, playbackRate]);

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
    bgEffect,
    accentColor,
    volume,
    eqPreset,
    playbackRate,
    sleepTimerMinutes,
    sleepRemainingSec,
    progressRatio,
    currentTimeMs,
    currentTimeText,
    totalTimeText,
    scStatus,
    offlineMode,
    savedTracks,
    onlineLibrary,
    favoriteIds,
    modeLabel,
    setWaveTheme,
    setBgEffect,
    setAccentColor,
    setVolume,
    setEqPreset,
    setPlaybackRate,
    setSleepTimer,
    toggleFavorite,
    removeSongAt,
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
    addExternalLinkTrack,
    clearOfflineTracks,
    switchToOfflineSaved,
    switchToOnline,
  };
}
