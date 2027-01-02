import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Mic,
  Pause,
  Pencil,
  Play,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import { AccentColor } from '../types/music';
import { requestNativeAudioPermission } from '../utils/androidPermissions';
import { ACCENT_THEMES } from '../utils/musicUtils';
import {
  deleteVoiceMemo,
  listVoiceMemos,
  renameVoiceMemo,
  saveVoiceMemo,
  VOICE_TAGS,
  VoiceMemoRecord,
  VoiceTagId,
} from '../utils/voiceVaultDb';

interface VoiceRecorderModalProps {
  accentColor: AccentColor;
  isMusicPlaying: boolean;
  onPauseMusic: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const SPEED_CYCLE = [1, 1.25, 1.5, 2, 0.75] as const;

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // ignore
    }
  }
  return '';
}

function fileExtForMime(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'm4a';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

function formatTimer(sec: number, showTenths = false): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const remSec = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  const base = `${String(mins).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
  return showTenths ? `${base}.${tenths}` : base;
}

function formatShortDate(ts: number): string {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    return `${hh}:${mm} · ${dd}/${mo}`;
  } catch {
    return '';
  }
}

function compressPeaks(raw: number[], count = 24): number[] {
  if (raw.length === 0) {
    return Array.from({ length: count }, (_, i) => 0.22 + ((i * 7) % 10) * 0.04);
  }
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const start = Math.floor((i * raw.length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * raw.length) / count));
    let peak = 0;
    for (let j = start; j < end && j < raw.length; j++) {
      if (raw[j] > peak) peak = raw[j];
    }
    out.push(Math.max(0.12, Math.min(1, peak)));
  }
  return out;
}

export const VoiceRecorderModal: React.FC<VoiceRecorderModalProps> = ({
  accentColor,
  isMusicPlaying,
  onPauseMusic,
  onClose,
  onToast,
}) => {
  const m = useWatchMetrics();
  const accent = ACCENT_THEMES[accentColor];
  const isCompact = m.round || m.tier === 'micro';
  const padX = m.round ? Math.max(24, Math.round(m.roundContentPadX * 0.72)) : 12;

  const [tab, setTab] = useState<'record' | 'list'>('record');
  const [selectedTag, setSelectedTag] = useState<VoiceTagId>('idea');
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(20).fill(0.14));
  const [micError, setMicError] = useState('');

  const [memos, setMemos] = useState<VoiceMemoRecord[]>([]);
  const [loadingMemos, setLoadingMemos] = useState(true);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [isMemoPaused, setIsMemoPaused] = useState(false);
  const [playCurrentSec, setPlayCurrentSec] = useState(0);
  const [playDurationSec, setPlayDurationSec] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startWallRef = useRef(0);
  const accumulatedMsRef = useRef(0);
  const rawPeaksRef = useRef<number[]>([]);
  const sampleTickRef = useRef(0);
  const discardOnStopRef = useRef(false);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const memoCountRef = useRef(0);

  useEffect(() => {
    memoCountRef.current = memos.length;
  }, [memos.length]);

  const tagMeta = VOICE_TAGS.find((t) => t.id === selectedTag) || VOICE_TAGS[0];

  const loadMemos = useCallback(async () => {
    setLoadingMemos(true);
    try {
      const items = await listVoiceMemos();
      setMemos(items);
    } catch {
      onToast('Không đọc được kho ghi âm');
    } finally {
      setLoadingMemos(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadMemos();
  }, [loadMemos]);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.src = '';
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPlayingId(null);
    setIsMemoPaused(false);
    setPlayCurrentSec(0);
    setPlayDurationSec(0);
  }, []);

  useEffect(() => {
    return () => {
      discardOnStopRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopMeter();
      stopTracks();
      stopPlayback();
    };
  }, [stopMeter, stopTracks, stopPlayback]);

  const startVisualizerLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!analyserRef.current) return;
      analyserRef.current.getByteFrequencyData(freqData);
      const count = 20;
      const step = Math.max(1, Math.floor((freqData.length * 0.65) / count));
      const nextBars: number[] = [];
      let avg = 0;
      for (let i = 0; i < count; i++) {
        let sum = 0;
        for (let j = 0; j < step; j++) {
          sum += freqData[i * step + j] || 0;
        }
        const norm = Math.max(0.1, Math.min(1, sum / (step * 210)));
        nextBars.push(norm);
        avg += norm;
      }
      avg /= count;
      sampleTickRef.current += 1;
      if (sampleTickRef.current % 3 === 0) {
        rawPeaksRef.current.push(avg);
      }
      setBars(nextBars);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const handleStartRecord = async () => {
    setMicError('');
    stopPlayback();

    if (typeof window !== 'undefined' && window.isSecureContext === false && !window.WatchAndroid) {
      setMicError('Cần mở bằng HTTPS hoặc APK để dùng micro');
      return;
    }

    requestNativeAudioPermission();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError('Thiết bị không hỗ trợ ghi âm');
      return;
    }

    if (isMusicPlaying) {
      onPauseMusic();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      rawPeaksRef.current = [];
      sampleTickRef.current = 0;
      discardOnStopRef.current = false;
      accumulatedMsRef.current = 0;
      startWallRef.current = Date.now();
      setElapsedSec(0);

      const activeTag = selectedTag;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const totalMs =
          accumulatedMsRef.current +
          (startWallRef.current > 0 ? Date.now() - startWallRef.current : 0);
        const durationSec = Math.max(0.4, totalMs / 1000);
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const peaks = compressPeaks(rawPeaksRef.current, 24);
        const blob = new Blob(chunksRef.current, { type: finalMime });

        stopMeter();
        stopTracks();
        recorderRef.current = null;
        startWallRef.current = 0;
        accumulatedMsRef.current = 0;
        setRecState('idle');
        setBars(Array(20).fill(0.14));

        if (discardOnStopRef.current || blob.size < 256) {
          return;
        }

        const now = Date.now();
        const tagInfo = VOICE_TAGS.find((t) => t.id === activeTag) || VOICE_TAGS[0];
        const countLabel = memoCountRef.current + 1;
        const memo: VoiceMemoRecord = {
          id: `vm-${now}-${Math.random().toString(36).slice(2, 6)}`,
          title: `${tagInfo.label} #${countLabel}`,
          tag: activeTag,
          createdAt: now,
          durationSec,
          mimeType: finalMime,
          peaks,
          blob,
        };

        try {
          await saveVoiceMemo(memo);
          setMemos((prev) => [memo, ...prev]);
          setElapsedSec(0);
          setTab('list');
          onToast('Đã lưu bản ghi âm');
        } catch {
          onToast('Không lưu được bản ghi');
        }
      };

      recorderRef.current = recorder;

      // Setup live Web Audio waveform analyser
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;
        src.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        startVisualizerLoop();
      }

      recorder.start(250);
      setRecState('recording');

      try {
        navigator.vibrate?.(18);
      } catch {
        // ignore
      }

      timerRef.current = setInterval(() => {
        if (startWallRef.current > 0) {
          setElapsedSec((accumulatedMsRef.current + (Date.now() - startWallRef.current)) / 1000);
        }
      }, 100);
    } catch (err) {
      stopTracks();
      const errInfo =
        err instanceof Error
          ? `${err.name} ${err.message}`.toLowerCase()
          : '';
      if (errInfo.includes('permissions policy') || errInfo.includes('disabled in this document')) {
        setMicError('Khung preview chặn micro — hãy mở app ở tab riêng');
      } else if (errInfo.includes('denied') || errInfo.includes('notallowed') || errInfo.includes('permission')) {
        setMicError('Chưa cấp quyền micro. Hãy bấm Cho phép trên trình duyệt/máy');
      } else {
        setMicError('Không mở được micro trên thiết bị này');
      }
    }
  };

  const handlePauseResume = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (recState === 'recording' && rec.state === 'recording') {
      try {
        rec.pause();
        accumulatedMsRef.current += Date.now() - startWallRef.current;
        startWallRef.current = 0;
        setRecState('paused');
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      } catch {
        // ignore
      }
    } else if (recState === 'paused' && rec.state === 'paused') {
      try {
        rec.resume();
        startWallRef.current = Date.now();
        setRecState('recording');
        startVisualizerLoop();
      } catch {
        // ignore
      }
    }
  };

  const handleStopAndSave = () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    try {
      navigator.vibrate?.(14);
    } catch {
      // ignore
    }
    discardOnStopRef.current = false;
    rec.stop();
  };

  const handleTogglePlayMemo = (memo: VoiceMemoRecord) => {
    if (playingId === memo.id && audioElRef.current) {
      if (audioElRef.current.paused) {
        if (isMusicPlaying) {
          onPauseMusic();
        }
        audioElRef.current.playbackRate = playbackSpeed;
        audioElRef.current.play().then(() => setIsMemoPaused(false)).catch(() => {});
      } else {
        audioElRef.current.pause();
        setIsMemoPaused(true);
      }
      return;
    }

    stopPlayback();
    if (isMusicPlaying) {
      onPauseMusic();
    }

    const url = URL.createObjectURL(memo.blob);
    audioUrlRef.current = url;
    const el = new Audio(url);
    el.playbackRate = playbackSpeed;
    audioElRef.current = el;
    setPlayingId(memo.id);
    setIsMemoPaused(false);
    setPlayCurrentSec(0);
    setPlayDurationSec(memo.durationSec || 1);

    el.onloadedmetadata = () => {
      el.playbackRate = playbackSpeed;
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setPlayDurationSec(el.duration);
      }
    };
    el.ontimeupdate = () => {
      setPlayCurrentSec(el.currentTime);
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setPlayDurationSec(el.duration);
      }
    };
    el.onended = () => {
      stopPlayback();
    };
    el.onerror = () => {
      stopPlayback();
      onToast('Không phát được bản ghi');
    };
    el.play().catch(() => {
      stopPlayback();
      onToast('Không phát được bản ghi');
    });
  };

  const handleSeek = (ratio: number) => {
    const el = audioElRef.current;
    if (!el) return;
    const target = Math.max(0, Math.min(1, ratio)) * (playDurationSec || 1);
    el.currentTime = target;
    setPlayCurrentSec(target);
  };

  const handleCycleSpeed = () => {
    const idx = SPEED_CYCLE.indexOf(playbackSpeed as (typeof SPEED_CYCLE)[number]);
    const next = SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
    setPlaybackSpeed(next);
    if (audioElRef.current) {
      audioElRef.current.playbackRate = next;
    }
  };

  const handleDeleteMemo = async (id: string) => {
    if (playingId === id) {
      stopPlayback();
    }
    try {
      await deleteVoiceMemo(id);
      setMemos((prev) => prev.filter((item) => item.id !== id));
      onToast('Đã xoá bản ghi');
    } catch {
      onToast('Không xoá được bản ghi');
    }
  };

  const handleSaveRename = async (id: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    try {
      await renameVoiceMemo(id, trimmed);
      setMemos((prev) => prev.map((item) => (item.id === id ? { ...item, title: trimmed } : item)));
      onToast('Đã đổi tên');
    } catch {
      onToast('Không đổi tên được');
    } finally {
      setEditingId(null);
    }
  };

  const handleDownloadMemo = (memo: VoiceMemoRecord) => {
    const url = URL.createObjectURL(memo.blob);
    const a = document.createElement('a');
    const safeName = memo.title.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1EA0-\u1EF9_-]+/g, '_');
    a.href = url;
    a.download = `${safeName || 'ghi-am'}.${fileExtForMime(memo.mimeType)}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Đang tải file ghi âm');
  };

  const isRecActive = recState === 'recording' || recState === 'paused';

  return (
    <div
      data-no-swipe="true"
      data-rotary-modal="true"
      className="absolute inset-0 z-50 bg-black flex flex-col overflow-hidden select-none"
      style={{
        paddingTop: m.round ? 14 : 10,
        paddingBottom: m.round ? 14 : 10,
        paddingLeft: padX,
        paddingRight: padX,
      }}
    >
      {/* Ambient OLED glow reacting to recording state */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-500"
        style={{
          background:
            recState === 'recording'
              ? 'radial-gradient(circle at 50% 42%, rgba(244,63,94,0.26) 0%, rgba(0,0,0,0.94) 68%)'
              : `radial-gradient(circle at 50% 42%, ${tagMeta.color}22 0%, rgba(0,0,0,0.94) 68%)`,
        }}
      />

      {/* Header */}
      <div className="relative z-10 flex items-center justify-between gap-2 shrink-0 mb-2">
        <div className="flex items-center gap-1.5 p-0.5 rounded-full glass-surface">
          <button
            type="button"
            onClick={() => setTab('record')}
            className={`h-6 px-2.5 rounded-full font-semibold cursor-pointer transition whitespace-nowrap ${
              tab === 'record' ? 'bg-white text-black' : 'text-white/75 hover:text-white'
            }`}
            style={{ fontSize: isCompact ? 9.5 : 10.5 }}
          >
            Ghi âm
          </button>
          <button
            type="button"
            disabled={isRecActive}
            onClick={() => setTab('list')}
            className={`h-6 px-2.5 rounded-full font-semibold cursor-pointer transition whitespace-nowrap ${
              tab === 'list' ? 'bg-white text-black' : 'text-white/75 hover:text-white'
            } ${isRecActive ? 'opacity-40 cursor-not-allowed' : ''}`}
            style={{ fontSize: isCompact ? 9.5 : 10.5 }}
          >
            Đã lưu ({memos.length})
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng ghi âm"
          className="w-7 h-7 rounded-full glass-chip text-white flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Content */}
      {tab === 'record' ? (
        <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-between py-1">
          {/* Tag selector */}
          <div className="flex flex-wrap items-center justify-center gap-1">
            {VOICE_TAGS.map((t) => {
              const active = t.id === selectedTag;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={isRecActive}
                  onClick={() => setSelectedTag(t.id)}
                  className={`h-6 px-2 rounded-full border flex items-center gap-1 cursor-pointer transition ${
                    active ? 'border-white/55 text-white' : 'border-white/15 text-white/60 hover:text-white'
                  } ${isRecActive ? 'opacity-50 cursor-default' : ''}`}
                  style={{
                    fontSize: isCompact ? 8.5 : 9.5,
                    background: active ? t.bg : 'rgba(255,255,255,0.05)',
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: t.color }}
                  />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Live Timer + Waveform Visualizer */}
          <div className="flex flex-col items-center justify-center gap-3 w-full">
            <div className="text-center">
              <p
                className="font-mono-num font-bold tracking-tight leading-none transition-colors"
                style={{
                  fontSize: isCompact ? 34 : m.tier === 'large' ? 48 : 40,
                  color: recState === 'recording' ? '#fb7185' : '#ffffff',
                  textShadow:
                    recState === 'recording'
                      ? '0 0 22px rgba(244,63,94,0.65)'
                      : `0 0 18px ${tagMeta.color}45`,
                }}
              >
                {formatTimer(elapsedSec, true)}
              </p>
              <p className="text-[9.5px] text-white/55 mt-1">
                {recState === 'recording'
                  ? 'Đang thu âm trực tiếp…'
                  : recState === 'paused'
                    ? 'Đang tạm dừng'
                    : 'Chạm nút micro để bắt đầu'}
              </p>
            </div>

            {/* 20-bar real-time audio spectrum */}
            <div
              className="flex items-center justify-center gap-[3px] w-full max-w-[240px]"
              style={{ height: isCompact ? 36 : 48 }}
            >
              {bars.map((v, i) => (
                <div
                  key={i}
                  className="rounded-full transition-[height] duration-75"
                  style={{
                    width: isCompact ? 3 : 4,
                    height: `${Math.max(12, Math.round(v * 100))}%`,
                    backgroundColor:
                      recState === 'recording'
                        ? '#fb7185'
                        : recState === 'paused'
                          ? 'rgba(255,255,255,0.4)'
                          : `${tagMeta.color}99`,
                    boxShadow:
                      recState === 'recording' && v > 0.35
                        ? '0 0 8px rgba(251,113,133,0.75)'
                        : undefined,
                  }}
                />
              ))}
            </div>

            {micError && (
              <p className="text-center text-[10px] text-rose-300 bg-rose-500/15 border border-rose-400/35 rounded-2xl px-2.5 py-1.5 max-w-[260px]">
                {micError}
              </p>
            )}
          </div>

          {/* Primary Giant Record Controls */}
          <div className="flex items-center justify-center gap-4 pb-1">
            {isRecActive && (
              <button
                type="button"
                onClick={handlePauseResume}
                aria-label={recState === 'recording' ? 'Tạm dừng thu' : 'Tiếp tục thu'}
                className="w-11 h-11 rounded-full glass-chip text-white flex items-center justify-center cursor-pointer active:scale-90 transition"
              >
                {recState === 'recording' ? (
                  <Pause className="w-4.5 h-4.5 fill-current" />
                ) : (
                  <Play className="w-4.5 h-4.5 fill-current ml-0.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={isRecActive ? handleStopAndSave : handleStartRecord}
              aria-label={isRecActive ? 'Dừng và lưu' : 'Bắt đầu ghi âm'}
              className={`rounded-full flex items-center justify-center cursor-pointer active:scale-90 transition-all border-2 ${
                recState === 'recording' ? 'animate-pulse' : ''
              }`}
              style={{
                width: isCompact ? 62 : 70,
                height: isCompact ? 62 : 70,
                borderColor: isRecActive ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.35)',
                background: isRecActive
                  ? 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)'
                  : `linear-gradient(135deg, ${tagMeta.color} 0%, ${accent.hex} 100%)`,
                boxShadow: isRecActive
                  ? '0 0 28px rgba(244,63,94,0.65), inset 0 1px 0 rgba(255,255,255,0.5)'
                  : `0 0 24px ${tagMeta.color}66, inset 0 1px 0 rgba(255,255,255,0.5)`,
              }}
            >
              {isRecActive ? (
                <Square className="w-6 h-6 fill-white text-white rounded-sm" />
              ) : (
                <Mic className="w-7 h-7 text-black" />
              )}
            </button>

            {isRecActive && (
              <button
                type="button"
                onClick={() => {
                  discardOnStopRef.current = true;
                  recorderRef.current?.stop();
                  onToast('Đã huỷ bản ghi');
                }}
                aria-label="Huỷ bản ghi"
                className="w-11 h-11 rounded-full glass-chip text-white/75 hover:text-rose-300 flex items-center justify-center cursor-pointer active:scale-90 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">
          {/* Speed pill bar when playback exists */}
          {memos.length > 0 && (
            <div className="flex items-center justify-between px-1 mb-1.5 shrink-0">
              <span className="text-[9.5px] text-white/55">
                Lưu cục bộ trên thiết bị
              </span>
              <button
                type="button"
                onClick={handleCycleSpeed}
                className="h-5 px-2 rounded-full glass-chip text-white font-mono-num text-[9.5px] font-semibold cursor-pointer active:scale-95"
              >
                {playbackSpeed}x
              </button>
            </div>
          )}

          {/* Scrollable Recordings List */}
          <div className="watch-scroll flex-1 min-h-0 overflow-y-auto space-y-2 pb-2 pr-0.5">
            {loadingMemos ? (
              <div className="h-full flex items-center justify-center text-[11px] text-white/50">
                Đang tải bản ghi…
              </div>
            ) : memos.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-2 px-4">
                <div className="w-11 h-11 rounded-full glass-surface flex items-center justify-center text-white/45">
                  <Mic className="w-5 h-5" />
                </div>
                <p className="text-[11px] font-semibold text-white/75">Chưa có bản ghi nào</p>
                <p className="text-[9.5px] text-white/45">
                  Chuyển sang tab Ghi âm để lưu ý tưởng hoặc đoạn hát đầu tiên.
                </p>
              </div>
            ) : (
              memos.map((memo) => {
                const tInfo = VOICE_TAGS.find((t) => t.id === memo.tag) || VOICE_TAGS[0];
                const isThisSelected = playingId === memo.id;
                const isThisPlaying = isThisSelected && !isMemoPaused;
                const progress = isThisSelected
                  ? Math.max(0, Math.min(1, playCurrentSec / (playDurationSec || memo.durationSec || 1)))
                  : 0;
                const isEditing = editingId === memo.id;

                return (
                  <div
                    key={memo.id}
                    className="rounded-2xl glass-surface p-2.5 flex flex-col gap-2"
                    style={{
                      borderColor: isThisSelected ? `${tInfo.color}70` : undefined,
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePlayMemo(memo)}
                        aria-label={isThisPlaying ? 'Tạm dừng' : 'Nghe lại'}
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition"
                        style={{
                          backgroundColor: isThisSelected ? tInfo.color : 'rgba(255,255,255,0.14)',
                          color: isThisSelected ? '#000000' : '#ffffff',
                        }}
                      >
                        {isThisPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveRename(memo.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              autoFocus
                              className="w-full min-w-0 bg-black/50 border border-white/25 rounded-lg px-1.5 py-0.5 text-[11px] text-white outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRename(memo.id)}
                              className="w-6 h-6 rounded-full bg-white text-black flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <p className="text-[11px] font-bold text-white truncate">{memo.title}</p>
                        )}
                        <div className="flex items-center gap-1.5 text-[9px] text-white/55 mt-0.5">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: tInfo.color }}
                          />
                          <span className="font-mono-num">
                            {isThisSelected
                              ? `${formatTimer(playCurrentSec)} / ${formatTimer(playDurationSec || memo.durationSec)}`
                              : formatTimer(memo.durationSec)}
                          </span>
                          <span>·</span>
                          <span className="truncate">{formatShortDate(memo.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Mini clickable waveform scrub bar */}
                    <button
                      type="button"
                      onClick={(e) => {
                        if (!isThisSelected) {
                          handleTogglePlayMemo(memo);
                          return;
                        }
                        const rect = e.currentTarget.getBoundingClientRect();
                        handleSeek((e.clientX - rect.left) / Math.max(1, rect.width));
                      }}
                      className="w-full h-6 flex items-center gap-[2px] px-0.5 cursor-pointer"
                      aria-label="Tua đoạn ghi âm"
                    >
                      {memo.peaks.map((pk, idx) => {
                        const barFrac = (idx + 0.5) / memo.peaks.length;
                        const active = isThisSelected && barFrac <= progress;
                        return (
                          <div
                            key={idx}
                            className="flex-1 rounded-full transition-colors"
                            style={{
                              height: `${Math.max(18, Math.round(pk * 100))}%`,
                              backgroundColor: active ? tInfo.color : 'rgba(255,255,255,0.22)',
                            }}
                          />
                        );
                      })}
                    </button>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(memo.id);
                          setEditDraft(memo.title);
                        }}
                        title="Đổi tên"
                        className="h-6 px-2 rounded-full glass-chip text-white/75 hover:text-white flex items-center gap-1 text-[9px] cursor-pointer active:scale-95"
                      >
                        <Pencil className="w-2.5 h-2.5" />
                        {!isCompact && <span>Tên</span>}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadMemo(memo)}
                        title="Tải file về máy"
                        className="h-6 px-2 rounded-full glass-chip text-white/75 hover:text-white flex items-center gap-1 text-[9px] cursor-pointer active:scale-95"
                      >
                        <Download className="w-2.5 h-2.5" />
                        {!isCompact && <span>Tải</span>}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMemo(memo.id)}
                        title="Xoá bản ghi"
                        className="h-6 px-2 rounded-full glass-chip text-rose-300 hover:text-rose-200 flex items-center gap-1 text-[9px] cursor-pointer active:scale-95"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                        {!isCompact && <span>Xoá</span>}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
