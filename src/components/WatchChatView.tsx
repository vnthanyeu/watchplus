import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crown,
  Disc3,
  MessageCircle,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  Smile,
  Trash2,
  UserPen,
  X,
} from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import {
  AccentColor,
  ChatConnectionStatus,
  ChatEntry,
  ChatUser,
  PmThread,
} from '../types/music';
import { EMO_LIST, nickColor, parseEmoticons } from '../utils/chatUtils';
import { requestNativeAudioPermission } from '../utils/androidPermissions';
import { ACCENT_THEMES } from '../utils/musicUtils';

export const SONG_CARD_PREFIX = '[[SONG_CARD]]';

export interface SongCardData {
  title: string;
  songIndex: number;
  roomCode: string;
}

export function encodeSongCard(title: string, songIndex: number, roomCode: string): string {
  const safeTitle = title.replace(/\|/g, ' ').slice(0, 90);
  return `${SONG_CARD_PREFIX}${safeTitle}||${songIndex}||${roomCode}`;
}

export function parseSongCard(text: string): SongCardData | null {
  if (!text.startsWith(SONG_CARD_PREFIX)) return null;
  const raw = text.slice(SONG_CARD_PREFIX.length);
  const parts = raw.split('||');
  const title = (parts[0] || 'Bài hát').trim();
  const parsedIdx = Number(parts[1]);
  const songIndex = Number.isFinite(parsedIdx) && parsedIdx >= 0 ? Math.floor(parsedIdx) : 0;
  const roomCode = (parts[2] || '').trim();
  return { title, songIndex, roomCode };
}

const QUICK_REPLIES = [
  { id: 'invite', label: '🎧 Nghe chung!', isInvite: true },
  { id: 'chill', label: '🔥 Chill quá', isInvite: false },
  { id: 'skip', label: '⏭️ Đổi bài', isInvite: false },
  { id: 'heart', label: '❤️', isInvite: false },
] as const;

const VOICE_MAX_S = 60;
const VOICE_MIN_MS = 800;
const VOICE_MAX_CHARS = 800000;
const VOICE_BARS = 28;
const LOCK_TAP_MS = 450;
const SWIPE_CANCEL_PX = 56;

const fmtSec = (s: number) =>
  `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

interface WatchChatViewProps {
  myId: string;
  myNick: string;
  isAdmin: boolean;
  status: ChatConnectionStatus;
  roomEntries: ChatEntry[];
  pmThreads: Record<string, PmThread>;
  activeThread: string;
  onlineUsers: ChatUser[];
  roomUnread: number;
  accentColor: AccentColor;
  onSend: (text: string) => boolean;
  onSendVoice: (dataUrl: string, durationSec: number, wave: string) => boolean;
  onChangeNick: (nick: string) => boolean;
  onOpenPM: (id: string, name: string) => void;
  onClosePM: (id: string) => void;
  onSelectThread: (id: string) => void;
  onKickUser: (id: string, name: string) => void;
  onHoldMusic: () => boolean;
  onReleaseMusic: (held: boolean) => void;
  onInviteListen: () => void;
  onJoinSharedRoom: (roomCode: string, songIndex?: number) => void;
  onToast: (msg: string) => void;
}

interface RecSession {
  starting: boolean;
  stream?: MediaStream;
  mr?: MediaRecorder;
  chunks: Blob[];
  mime: string;
  startTs: number;
  peaks: number[];
  send: boolean;
  dur: number;
  held: boolean;
  ac?: AudioContext;
  an?: AnalyserNode | null;
  buf?: Uint8Array<ArrayBuffer>;
  tick?: ReturnType<typeof setInterval>;
}

function RichMessageText({ text }: { text: string }) {
  const parts = parseEmoticons(text);
  return (
    <>
      {parts.map((part, idx) =>
        part.type === 'emo' ? (
          <span key={idx} title={part.code} className="text-[14px] leading-none mx-0.5">
            {part.emoji}
          </span>
        ) : (
          <React.Fragment key={idx}>{part.value}</React.Fragment>
        ),
      )}
    </>
  );
}

interface VoiceBubbleProps {
  entryKey: string;
  voiceUrl: string;
  durationSec: number;
  wave?: string;
  playingKey: string | null;
  isPaused: boolean;
  progressSec: number;
  progressRatio: number;
  compact: boolean;
  onPlayVoice: (key: string, url: string, durationSec: number) => void;
}

const VoiceBubble: React.FC<VoiceBubbleProps> = ({
  entryKey,
  voiceUrl,
  durationSec,
  wave,
  playingKey,
  isPaused,
  progressSec,
  progressRatio,
  compact,
  onPlayVoice,
}) => {
  const isCurrent = playingKey === entryKey;
  const activePlaying = isCurrent && !isPaused;
  const cleanWave = (wave || '').replace(/[^1-9]/g, '').slice(0, VOICE_BARS);
  const litBars = isCurrent ? Math.round(Math.min(1, Math.max(0, progressRatio)) * VOICE_BARS) : 0;
  const displaySec = isCurrent ? progressSec : durationSec;

  return (
    <button
      type="button"
      onClick={() => onPlayVoice(entryKey, voiceUrl, durationSec)}
      aria-label={activePlaying ? 'Tạm dừng tin nhắn thoại' : 'Nghe tin nhắn thoại'}
      className={`mt-1 flex items-center gap-1.5 px-2 py-1.5 rounded-xl glass-surface active:scale-[0.98] transition cursor-pointer w-full ${
        compact ? 'max-w-[180px]' : 'max-w-[235px]'
      }`}
    >
      <span
        className={`rounded-full flex items-center justify-center shrink-0 transition-colors ${
          compact ? 'w-5 h-5' : 'w-6 h-6'
        } ${
          activePlaying
            ? 'bg-[#ff2e88] text-white shadow-[0_0_10px_rgba(255,46,136,0.55)]'
            : 'bg-[#00f5d4] text-black shadow-[0_0_10px_rgba(0,245,212,0.45)]'
        }`}
      >
        {activePlaying ? (
          <Pause className={compact ? 'w-2.5 h-2.5 fill-current' : 'w-3 h-3 fill-current'} />
        ) : (
          <Play
            className={`${compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} fill-current ml-0.5`}
          />
        )}
      </span>

      <span className="flex items-center justify-between gap-[1.5px] flex-1 min-w-0 h-5 overflow-hidden">
        {Array.from({ length: VOICE_BARS }).map((_, i) => {
          const lv =
            cleanWave.length >= 8
              ? Number(cleanWave[Math.floor((i * cleanWave.length) / VOICE_BARS)])
              : 3 + ((i * 7) % 5);
          const barH = compact ? Math.round(3 + lv * 1.45) : 4 + lv * 1.7;
          const lit = i < litBars;
          return (
            <span
              key={i}
              className={`flex-1 max-w-[2.5px] min-w-[1.5px] rounded-full transition-colors ${
                lit ? 'bg-cyan-400' : 'bg-white/35'
              }`}
              style={{ height: barH }}
            />
          );
        })}
      </span>

      <span className="font-mono-num text-[9.5px] text-zinc-200 shrink-0 min-w-[24px] text-right">
        {fmtSec(displaySec)}
      </span>
    </button>
  );
};

export const WatchChatView: React.FC<WatchChatViewProps> = ({
  myId,
  myNick,
  isAdmin,
  status,
  roomEntries,
  pmThreads,
  activeThread,
  onlineUsers,
  roomUnread,
  accentColor,
  onSend,
  onSendVoice,
  onChangeNick,
  onOpenPM,
  onClosePM,
  onSelectThread,
  onKickUser,
  onHoldMusic,
  onReleaseMusic,
  onInviteListen,
  onJoinSharedRoom,
  onToast,
}) => {
  const m = useWatchMetrics();
  const theme = ACCENT_THEMES[accentColor];
  const [draft, setDraft] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
  const [showNickModal, setShowNickModal] = useState(false);
  const [nickInput, setNickInput] = useState(myNick);
  const [pendingKick, setPendingKick] = useState<ChatUser | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);

  // Voice recording state (Zalo-style: hold to record, release to send, swipe left to cancel, tap to lock hands-free)
  const [recording, setRecording] = useState(false);
  const [recLocked, setRecLocked] = useState(false);
  const [recCancelZone, setRecCancelZone] = useState(false);
  const [recElapsedSec, setRecElapsedSec] = useState(0);

  const recRef = useRef<RecSession | null>(null);
  const recLockedRef = useRef(false);
  const micDownRef = useRef<{ x: number; cancel: boolean; up: boolean } | null>(null);
  const recSendBtnRef = useRef<HTMLButtonElement | null>(null);

  // Stable refs for callbacks used inside asynchronous recorder/audio listeners
  const onSendVoiceRef = useRef(onSendVoice);
  const onHoldMusicRef = useRef(onHoldMusic);
  const onReleaseMusicRef = useRef(onReleaseMusic);
  const onToastRef = useRef(onToast);
  onSendVoiceRef.current = onSendVoice;
  onHoldMusicRef.current = onHoldMusic;
  onReleaseMusicRef.current = onReleaseMusic;
  onToastRef.current = onToast;

  // Voice playback state (single shared HTMLAudioElement matching index_92dcff1a.html)
  const [playingVoiceKey, setPlayingVoiceKey] = useState<string | null>(null);
  const [voicePaused, setVoicePaused] = useState(true);
  const [voiceProgressSec, setVoiceProgressSec] = useState(0);
  const [voiceProgressRatio, setVoiceProgressRatio] = useState(0);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceCurRef = useRef<{
    key: string;
    dur: number;
    held: boolean;
  } | null>(null);

  const threadList = Object.values(pmThreads);
  const activePm = activeThread !== 'room' ? pmThreads[activeThread] : undefined;
  const entries = activePm ? activePm.entries : roomEntries;

  useEffect(() => {
    setNickInput(myNick);
  }, [myNick]);

  useEffect(() => {
    const el = logRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries.length, activeThread]);

  const stopVoicePlayback = useCallback(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
    }
    const cur = voiceCurRef.current;
    if (!cur) return;
    voiceCurRef.current = null;
    setPlayingVoiceKey(null);
    setVoicePaused(true);
    setVoiceProgressSec(0);
    setVoiceProgressRatio(0);
    onReleaseMusicRef.current(cur.held);
  }, []);

  const resetRecUI = useCallback(() => {
    recLockedRef.current = false;
    setRecording(false);
    setRecLocked(false);
    setRecCancelZone(false);
    setRecElapsedSec(0);
  }, []);

  const lockRecording = useCallback(() => {
    const r = recRef.current;
    if (!r || r.starting) return;
    recLockedRef.current = true;
    setRecLocked(true);
    setRecCancelZone(false);
    requestAnimationFrame(() => recSendBtnRef.current?.focus());
  }, []);

  const finishRecording = useCallback((r: RecSession) => {
    if (r.stream) {
      r.stream.getTracks().forEach((t) => t.stop());
    }
    if (r.ac) {
      try {
        r.ac.close();
      } catch {
        // ignore
      }
    }
    onReleaseMusicRef.current(r.held);

    if (!r.send) return;
    if (r.dur * 1000 < VOICE_MIN_MS) {
      onToastRef.current('Ghi âm quá ngắn, hãy giữ nút mic lâu hơn');
      return;
    }

    const pk = r.peaks;
    const mx = Math.max(...pk, 0.05);
    let w = '';
    for (let i = 0; i < VOICE_BARS; i++) {
      const start = Math.floor((i * pk.length) / VOICE_BARS);
      const end = Math.max(Math.floor(((i + 1) * pk.length) / VOICE_BARS), start + 1);
      const seg = pk.slice(start, end);
      const segMax = Math.max(...seg, 0);
      w += String(Math.max(1, Math.min(9, Math.round((segMax / mx) * 9))));
    }

    const blob = new Blob(r.chunks, { type: r.mime });
    if (blob.size === 0) return;

    const fr = new FileReader();
    fr.onload = () => {
      const url = typeof fr.result === 'string' ? fr.result : '';
      if (!url) return;
      if (url.length > VOICE_MAX_CHARS) {
        onToastRef.current('Tin nhắn thoại quá lớn');
        return;
      }
      onSendVoiceRef.current(url, r.dur, w);
    };
    fr.readAsDataURL(blob);
  }, []);

  const stopRecording = useCallback(
    (send: boolean) => {
      const r = recRef.current;
      if (!r) return;
      recRef.current = null;
      micDownRef.current = null;
      resetRecUI();
      if (r.starting) return;
      if (r.tick) clearInterval(r.tick);
      r.send = send;
      r.dur = (Date.now() - r.startTs) / 1000;
      try {
        if (r.mr && r.mr.state !== 'inactive') {
          r.mr.stop();
        } else {
          finishRecording(r);
        }
      } catch {
        finishRecording(r);
      }
    },
    [finishRecording, resetRecUI],
  );

  const startRecording = useCallback(async (): Promise<boolean> => {
    if (recRef.current) return false;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onToastRef.current('Thiết bị không hỗ trợ ghi âm (cần https)');
      return false;
    }

    stopVoicePlayback();
    setShowEmoji(false);
    setShowUsers(false);

    const r: RecSession = {
      starting: true,
      chunks: [],
      mime: 'audio/webm',
      startTs: 0,
      peaks: [],
      send: false,
      dur: 0,
      held: false,
    };
    recRef.current = r;
    setRecording(true);
    setRecElapsedSec(0);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (err) {
      if (recRef.current === r) {
        recRef.current = null;
        resetRecUI();
      }
      const denied = err instanceof Error && err.name === 'NotAllowedError';
      if (denied) {
        const promptedNative = requestNativeAudioPermission();
        onToastRef.current(
          promptedNative
            ? 'Hãy bấm Cho phép Micro rồi giữ mic ghi lại'
            : 'Bạn chưa cho phép dùng micro',
        );
      } else {
        onToastRef.current('Không mở được micro');
      }
      return false;
    }

    if (recRef.current !== r) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }

    const mimeCandidates = [
      'audio/mp4;codecs=mp4a.40.2',
      'audio/mp4',
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
    ];
    const mime =
      mimeCandidates.find((t) => {
        try {
          return MediaRecorder.isTypeSupported(t);
        } catch {
          return false;
        }
      }) || '';

    let mr: MediaRecorder;
    try {
      mr = new MediaRecorder(stream, {
        ...(mime ? { mimeType: mime } : {}),
        audioBitsPerSecond: /mp4/.test(mime) ? 32000 : 24000,
      });
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      recRef.current = null;
      resetRecUI();
      onToastRef.current('Không khởi tạo được bộ ghi âm');
      return false;
    }

    r.starting = false;
    r.stream = stream;
    r.mr = mr;
    r.mime = mr.mimeType || mime || 'audio/webm';
    r.startTs = Date.now();
    r.held = onHoldMusicRef.current();

    try {
      const AC =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AC) {
        const ac = new AC();
        const an = ac.createAnalyser();
        an.fftSize = 256;
        ac.createMediaStreamSource(stream).connect(an);
        r.ac = ac;
        r.an = an;
        r.buf = new Uint8Array(an.fftSize) as Uint8Array<ArrayBuffer>;
      }
    } catch {
      r.an = null;
    }

    mr.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) r.chunks.push(ev.data);
    };
    mr.onstop = () => finishRecording(r);
    mr.start(250);

    r.tick = setInterval(() => {
      let lv = 0.2 + Math.random() * 0.3;
      if (r.an && r.buf) {
        r.an.getByteTimeDomainData(r.buf);
        let sum = 0;
        for (let i = 0; i < r.buf.length; i++) {
          const x = (r.buf[i] - 128) / 128;
          sum += x * x;
        }
        lv = Math.min(1, Math.sqrt(sum / r.buf.length) * 4);
      }
      r.peaks.push(lv);
      const elapsedMs = Date.now() - r.startTs;
      setRecElapsedSec(elapsedMs / 1000);
      if (elapsedMs >= VOICE_MAX_S * 1000) {
        stopRecording(true);
        onToastRef.current(`Đã đạt tối đa ${VOICE_MAX_S} giây`);
      }
    }, 80);

    return true;
  }, [finishRecording, resetRecUI, stopRecording, stopVoicePlayback]);

  // Setup single Audio element listeners once
  useEffect(() => {
    const audio = new Audio();
    voiceAudioRef.current = audio;

    const onPlay = () => setVoicePaused(false);
    const onPause = () => {
      if (!audio.ended) setVoicePaused(true);
    };
    const onEnded = () => stopVoicePlayback();
    const onError = () => {
      if (voiceCurRef.current) {
        onToastRef.current('Không phát được tin nhắn thoại này');
        stopVoicePlayback();
      }
    };
    const onTimeUpdate = () => {
      const cur = voiceCurRef.current;
      if (!cur) return;
      const tot =
        cur.dur || (Number.isFinite(audio.duration) ? audio.duration : 0);
      setVoiceProgressSec(audio.currentTime);
      setVoiceProgressRatio(tot > 0 ? Math.min(1, audio.currentTime / tot) : 0);
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('timeupdate', onTimeUpdate);

    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      stopRecording(false);
      stopVoicePlayback();
      voiceAudioRef.current = null;
    };
  }, [stopRecording, stopVoicePlayback]);

  // Escape stops active recording (cancels) or closes overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && recRef.current) {
        e.preventDefault();
        stopRecording(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stopRecording]);

  const handleMicPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    if (recRef.current) return;
    const md = { x: e.clientX, cancel: false, up: false };
    micDownRef.current = md;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    startRecording().then((ok) => {
      if (ok && md.up && micDownRef.current === md) {
        micDownRef.current = null;
        lockRecording();
      } else if (!ok && micDownRef.current === md) {
        micDownRef.current = null;
      }
    });
  };

  const handleMicPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const md = micDownRef.current;
    const r = recRef.current;
    if (!md || !r || r.starting || recLockedRef.current) return;
    const shouldCancel = e.clientX - md.x < -SWIPE_CANCEL_PX;
    if (shouldCancel !== md.cancel) {
      md.cancel = shouldCancel;
      setRecCancelZone(shouldCancel);
    }
  };

  const handleMicUp = (canceled: boolean) => {
    const md = micDownRef.current;
    if (!md) return;
    const r = recRef.current;
    if (!r || r.starting) {
      md.up = true;
      if (canceled) stopRecording(false);
      return;
    }
    micDownRef.current = null;
    if (canceled || md.cancel) {
      stopRecording(false);
    } else if (Date.now() - r.startTs < LOCK_TAP_MS) {
      lockRecording();
    } else {
      stopRecording(true);
    }
  };

  const handleMicClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Keyboard activation (Enter/Space) starts locked recording
    if (e.detail === 0 && !recRef.current) {
      startRecording().then((ok) => {
        if (ok) lockRecording();
      });
    }
  };

  const handlePlayVoice = (key: string, url: string, dur: number) => {
    const audio = voiceAudioRef.current;
    if (!audio) return;

    if (voiceCurRef.current?.key === key) {
      if (audio.paused) {
        audio.play().catch(() => {});
      } else {
        audio.pause();
      }
      return;
    }

    stopVoicePlayback();
    const held = onHoldMusicRef.current();
    voiceCurRef.current = { key, dur, held };
    setPlayingVoiceKey(key);
    setVoicePaused(false);
    setVoiceProgressSec(0);
    setVoiceProgressRatio(0);
    audio.src = url;
    audio.play().catch(() => {
      onToastRef.current('Không phát được tin nhắn thoại này');
      stopVoicePlayback();
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (onSend(draft)) {
      setDraft('');
      setShowEmoji(false);
    }
  };

  const handleSaveNick = (e: React.FormEvent) => {
    e.preventDefault();
    if (onChangeNick(nickInput)) {
      setShowNickModal(false);
    }
  };

  const dotColor =
    status === 'on'
      ? 'bg-emerald-500 shadow-[0_0_6px_#10b981]'
      : status === 'err'
        ? 'bg-red-500 shadow-[0_0_6px_#ef4444]'
        : 'bg-zinc-500';

  const btnSize = m.round ? 30 : m.tier === 'micro' ? 30 : m.tier === 'large' ? 40 : 34;
  const emojiCols = m.round ? 5 : m.tier === 'micro' ? 5 : m.tier === 'large' ? 7 : 6;
  const isCompact = m.round || m.tier === 'micro' || m.tier === 'compact';

  return (
    <div
      className="relative flex flex-col h-full w-full"
      style={{ paddingLeft: m.padX, paddingRight: m.padX }}
      data-no-swipe="true"
    >
      {/* Compact Chat Header */}
      <div
        className="flex items-center justify-between gap-1 pb-1.5 border-b border-white/10 shrink-0"
        style={
          m.round
            ? {
                paddingLeft: Math.max(4, Math.round(m.roundHeaderPadX - m.padX) - 10),
                paddingRight: Math.max(4, Math.round(m.roundHeaderPadX - m.padX) - 10),
              }
            : undefined
        }
      >
        <button
          type="button"
          onClick={() => {
            setShowEmoji(false);
            setShowUsers((v) => !v);
          }}
          aria-label="Danh sách đang online"
          className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left hover:opacity-90"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`}
            aria-label={
              status === 'on'
                ? 'Đã kết nối'
                : status === 'err'
                  ? 'Lỗi kết nối'
                  : 'Đang kết nối'
            }
          />
          <span
            className="font-bold text-white truncate"
            style={{ fontSize: m.round ? 10.5 : m.tier === 'micro' ? 10.5 : m.tier === 'large' ? 13 : 11.5 }}
          >
            {activePm
              ? activePm.name
              : m.round
                ? `Chat · ${onlineUsers.length}`
                : `Phòng chat · ${onlineUsers.length} online`}
          </span>
          {isAdmin && (
            <Crown className="w-3 h-3 text-amber-300 shrink-0" aria-label="Admin" />
          )}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNickInput(myNick);
              setShowNickModal(true);
            }}
            aria-label="Đổi tên hiển thị"
            title={`Tên: ${myNick}`}
            className="w-6 h-6 rounded-full glass-surface text-zinc-200 flex items-center justify-center active:scale-95 cursor-pointer"
          >
            <UserPen className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={onInviteListen}
            aria-label="Gửi lời mời nghe chung"
            className="h-6 px-2 rounded-full text-[9.5px] font-bold flex items-center gap-0.5 active:scale-95 cursor-pointer whitespace-nowrap"
            style={{
              background: `linear-gradient(135deg, #a855f7, ${theme.hex})`,
              color: '#ffffff',
              boxShadow: `0 0 10px ${theme.glow}`,
            }}
          >
            <Plus className="w-2.5 h-2.5" />
            <span>Mời nghe</span>
          </button>
        </div>
      </div>

      {/* PM Thread Tabs */}
      {threadList.length > 0 && (
        <div className="flex items-center gap-1 py-1 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => onSelectThread('room')}
            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
              activeThread === 'room'
                ? 'bg-purple-600 text-white'
                : 'glass-surface text-zinc-300'
            }`}
          >
            <span>Chung</span>
            {roomUnread > 0 && (
              <span className="text-[9px] bg-red-500 text-white rounded-full px-1">
                {roomUnread}
              </span>
            )}
          </button>
          {threadList.map((thread) => (
            <div
              key={thread.id}
              className={`flex items-center rounded-lg text-[10.5px] font-semibold whitespace-nowrap shrink-0 ${
                activeThread === thread.id
                  ? 'bg-purple-600 text-white'
                  : 'glass-surface text-zinc-300'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectThread(thread.id)}
                className="pl-2 pr-1 py-1 flex items-center gap-1 cursor-pointer max-w-[96px]"
              >
                <span className="truncate">{thread.name}</span>
                {thread.unread > 0 && (
                  <span className="text-[9px] bg-red-500 text-white rounded-full px-1">
                    {thread.unread}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onClosePM(thread.id)}
                aria-label={`Đóng chat với ${thread.name}`}
                className="pr-1.5 pl-0.5 py-1 opacity-75 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Scrollable Chat Messages */}
      <div
        ref={logRef}
        className="flex-1 min-h-0 watch-scroll py-1.5 space-y-1.5"
        style={{ fontSize: m.bodyPx }}
      >
        {entries.map((entry) => {
          if (entry.kind === 'sys') {
            return (
              <div
                key={entry.key}
                className="text-center text-[10.5px] italic text-zinc-400 px-1"
              >
                {entry.text}
              </div>
            );
          }
          const dt = new Date(entry.timeMs);
          const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
            dt.getMinutes(),
          ).padStart(2, '0')}`;
          return (
            <div
              key={entry.key}
              className={`leading-snug break-words px-2.5 py-1.5 rounded-2xl ${
                entry.mine
                  ? 'bg-purple-500/26 backdrop-blur-xl border border-purple-300/38 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                  : 'glass-chip text-zinc-100'
              }`}
            >
              <div>
                {m.tier !== 'micro' && (
                  <span className="font-mono-num text-[9.5px] text-zinc-500 mr-1.5">
                    {timeStr}
                  </span>
                )}
                <span
                  className="font-bold mr-1"
                  style={{ color: nickColor(entry.u || '?') }}
                >
                  {entry.ad ? '👑 ' : ''}
                  {entry.u}:
                </span>
              {entry.kind === 'msg' && (() => {
                const songCard = parseSongCard(entry.text);
                if (songCard) {
                  return (
                    <div
                      className="mt-1 p-2 rounded-xl glass-surface border flex items-center gap-2"
                      style={{
                        borderColor: `${theme.hex}55`,
                        boxShadow: `0 0 12px ${theme.softBg}`,
                      }}
                    >
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 vinyl-spin"
                        style={{
                          background: `radial-gradient(circle, ${theme.hex} 0%, #111827 70%)`,
                          boxShadow: `0 0 8px ${theme.glow}`,
                        }}
                      >
                        <Disc3 className="w-4 h-4 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[9.5px] text-zinc-400 leading-none mb-0.5">
                          Đang nghe{songCard.roomCode ? ` · ID ${songCard.roomCode}` : ''}
                        </div>
                        <div className="text-[11px] font-bold text-white truncate">
                          {songCard.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinSharedRoom(songCard.roomCode, songCard.songIndex)}
                        className="px-2 py-1 rounded-full text-[9.5px] font-bold whitespace-nowrap shrink-0 active:scale-95 cursor-pointer"
                        style={{
                          backgroundColor: theme.hex,
                          color: theme.contrastText,
                          boxShadow: `0 0 10px ${theme.glow}`,
                        }}
                      >
                        Nghe cùng
                      </button>
                    </div>
                  );
                }
                return (
                  <span>
                    <RichMessageText text={entry.text} />
                  </span>
                );
              })()}
              </div>

              {entry.kind === 'voice' && entry.voiceUrl && (
                <VoiceBubble
                  entryKey={entry.key}
                  voiceUrl={entry.voiceUrl}
                  durationSec={entry.voiceDur ?? 0}
                  wave={entry.voiceWave}
                  playingKey={playingVoiceKey}
                  isPaused={voicePaused}
                  progressSec={voiceProgressSec}
                  progressRatio={voiceProgressRatio}
                  compact={isCompact}
                  onPlayVoice={handlePlayVoice}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Emoji Drawer */}
      {showEmoji && !recording && (
        <div
          className="mb-1 max-h-28 watch-scroll grid gap-1 p-1.5 rounded-xl glass-surface shrink-0"
          style={{ gridTemplateColumns: `repeat(${emojiCols}, minmax(0, 1fr))` }}
        >
          {EMO_LIST.slice(0, 48).map(([code, emoji]) => (
            <button
              key={code}
              type="button"
              title={code}
              onClick={() => setDraft((prev) => `${prev}${prev ? ' ' : ''}${code} `)}
              className="h-8 rounded-lg flex items-center justify-center text-[16px] hover:bg-white/10 active:scale-90 cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Quick-Reply Chip Bar */}
      {!recording && (
        <div className="flex items-center gap-1 pt-1 pb-0.5 overflow-x-auto no-scrollbar shrink-0">
          {QUICK_REPLIES.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                if (chip.isInvite) {
                  onInviteListen();
                } else {
                  onSend(chip.label);
                }
              }}
              className="px-2.5 py-1 rounded-full glass-chip text-zinc-100 hover:text-white hover:bg-white/14 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              style={{ fontSize: m.tier === 'micro' ? 9.5 : 10.5 }}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* Composer / Zalo-style Hold-to-Record Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1 pt-0.5 pb-0.5 shrink-0"
        style={
          m.round
            ? {
                paddingLeft: Math.max(4, Math.round((m.roundDockPadX - m.padX) * 0.55)),
                paddingRight: Math.max(4, Math.round((m.roundDockPadX - m.padX) * 0.55)),
              }
            : undefined
        }
      >
        {recording ? (
          <>
            {recLocked && (
              <button
                type="button"
                onClick={() => stopRecording(false)}
                aria-label="Hủy ghi âm"
                title="Hủy"
                className="rounded-xl bg-zinc-800/90 border border-white/15 text-zinc-200 flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
                style={{ width: btnSize, height: btnSize }}
              >
                <Trash2 className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              </button>
            )}

            <div
              className={`flex-1 min-w-0 px-2 rounded-xl border flex items-center justify-between gap-1 font-mono-num transition-colors ${
                recCancelZone
                  ? 'bg-red-600/30 border-red-400 text-red-200'
                  : 'bg-red-500/15 border-red-500/45 text-red-200'
              }`}
              style={{ height: btnSize, fontSize: m.tier === 'micro' ? 10 : 11 }}
            >
              <span className="flex items-center gap-1.5 shrink-0">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                <span>{fmtSec(recElapsedSec)}</span>
              </span>
              {!recLocked && (
                <span className="truncate text-[10px] font-sans opacity-90">
                  {recCancelZone ? 'Thả để hủy' : '‹ Vuốt trái hủy'}
                </span>
              )}
              {recLocked && (
                <span className="text-[10px] font-sans text-zinc-300 shrink-0">
                  /{fmtSec(VOICE_MAX_S)}
                </span>
              )}
            </div>

            {recLocked ? (
              <button
                ref={recSendBtnRef}
                type="button"
                onClick={() => stopRecording(true)}
                aria-label="Gửi tin nhắn thoại"
                title="Gửi ghi âm"
                className="rounded-xl bg-[#ff2e88] text-white flex items-center justify-center shrink-0 active:scale-95 cursor-pointer shadow-[0_0_12px_rgba(255,46,136,0.45)]"
                style={{ width: btnSize, height: btnSize }}
              >
                <Send className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              </button>
            ) : (
              <button
                type="button"
                onPointerMove={handleMicPointerMove}
                onPointerUp={() => handleMicUp(false)}
                onPointerCancel={() => handleMicUp(true)}
                onContextMenu={(e) => e.preventDefault()}
                aria-label="Đang ghi âm"
                className={`rounded-xl flex items-center justify-center shrink-0 touch-none select-none cursor-pointer transition-transform ${
                  recCancelZone
                    ? 'bg-red-600 text-white scale-95'
                    : 'bg-[#ff2e88] text-white scale-105 shadow-[0_0_14px_rgba(255,46,136,0.65)]'
                }`}
                style={{ width: btnSize, height: btnSize }}
              >
                <Mic className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              </button>
            )}
          </>
        ) : (
          <>
            {m.tier !== 'micro' && !m.round && (
              <button
                type="button"
                onClick={() => {
                  setShowUsers(false);
                  setShowEmoji((v) => !v);
                }}
                aria-label="Chọn biểu tượng cảm xúc"
                className={`rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                  showEmoji ? 'bg-purple-600 text-white' : 'glass-surface text-zinc-200'
                }`}
                style={{ width: btnSize - 2, height: btnSize }}
              >
                <Smile className="w-3.5 h-3.5" />
              </button>
            )}

            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={300}
              placeholder={activePm ? `Nhắn ${activePm.name}...` : 'Nhắn tin...'}
              className="flex-1 min-w-0 px-2.5 rounded-full glass-input text-white placeholder:text-white/45 focus:outline-none focus:border-[#00f5d4]/70"
              style={{ height: btnSize, fontSize: m.bodyPx }}
            />

            <button
              type="button"
              onPointerDown={handleMicPointerDown}
              onPointerMove={handleMicPointerMove}
              onPointerUp={() => handleMicUp(false)}
              onPointerCancel={() => handleMicUp(true)}
              onContextMenu={(e) => e.preventDefault()}
              onClick={handleMicClick}
              aria-label="Gửi tin nhắn thoại"
              title="Giữ để ghi, thả để gửi, vuốt trái để hủy; chạm nhanh để khóa rảnh tay"
              className="rounded-full bg-[#00f5d4]/22 backdrop-blur-xl border border-[#00f5d4]/55 text-[#00f5d4] flex items-center justify-center shrink-0 active:scale-95 touch-none select-none cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_0_12px_rgba(0,245,212,0.28)]"
              style={{ width: btnSize, height: btnSize }}
            >
              <Mic className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            </button>

            <button
              type="submit"
              aria-label="Gửi tin nhắn"
              className="rounded-full bg-[#ff2e88] border border-white/35 glass-gloss text-white flex items-center justify-center shrink-0 active:scale-95 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_0_12px_rgba(255,46,136,0.48)]"
              style={{ width: btnSize, height: btnSize }}
            >
              <Send className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            </button>
          </>
        )}
      </form>

      {/* Online Users Overlay Sheet */}
      {showUsers && (
        <div className="absolute inset-0 z-20 glass-backdrop flex items-center justify-center p-3">
          <div
            className={`w-full max-h-[84%] flex flex-col glass-modal p-3 ${
              m.round ? 'rounded-[28px]' : 'rounded-[24px]'
            }`}
            style={{ maxWidth: m.round ? m.roundModalMaxW : 320 }}
          >
          <div className="flex items-center justify-between pb-2 border-b border-white/12 shrink-0">
            <span className="text-[12px] font-bold text-white">
              Đang online ({onlineUsers.length})
            </span>
            <button
              type="button"
              onClick={() => setShowUsers(false)}
              aria-label="Đóng"
              className="w-7 h-7 rounded-full glass-chip text-zinc-200 flex items-center justify-center cursor-pointer active:scale-95"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 watch-scroll py-2 space-y-1.5">
            {onlineUsers.map((user) => {
              const isMe = user.id === myId;
              return (
                <div
                  key={user.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl glass-surface"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    {user.ad && <Crown className="w-3 h-3 text-amber-300 shrink-0" />}
                    <span
                      className={`text-[12px] truncate ${
                        isMe ? 'font-bold text-white' : 'text-zinc-200'
                      }`}
                    >
                      {user.n}
                      {isMe ? ' (bạn)' : ''}
                    </span>
                  </div>
                  {!isMe && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenPM(user.id, user.n);
                          setShowUsers(false);
                        }}
                        aria-label={`Chat riêng với ${user.n}`}
                        className="w-8 h-8 rounded-lg bg-purple-600/30 text-purple-200 flex items-center justify-center cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setPendingKick(user)}
                          aria-label={`Đuổi ${user.n}`}
                          className="w-8 h-8 rounded-lg bg-red-500/20 text-red-400 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </div>
        </div>
      )}

      {/* Nickname Edit Modal */}
      {showNickModal && (
        <div className="absolute inset-0 z-30 glass-backdrop flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNick}
            className={`w-full space-y-3 glass-modal p-3.5 ${
              m.round ? 'rounded-[28px]' : 'rounded-[24px]'
            }`}
            style={{ maxWidth: m.round ? m.roundModalMaxW : 270 }}
          >
            <div className="text-center">
              <p className="text-[13px] font-bold text-white">Tên hiển thị</p>
              <p className="text-[10.5px] text-zinc-300/80">Tối đa 16 ký tự</p>
            </div>
            <input
              type="text"
              value={nickInput}
              onChange={(e) => setNickInput(e.target.value)}
              maxLength={16}
              autoFocus
              className="w-full h-10 px-3 rounded-full glass-input text-[13px] text-white text-center focus:outline-none focus:border-purple-300"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowNickModal(false)}
                className="flex-1 h-9 rounded-full glass-chip text-zinc-100 text-[12px] font-semibold cursor-pointer active:scale-95"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="flex-1 h-9 rounded-full bg-purple-500 border border-purple-200/40 glass-gloss text-white text-[12px] font-semibold cursor-pointer active:scale-95"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Kick Confirmation Modal */}
      {pendingKick && (
        <div className="absolute inset-0 z-40 glass-backdrop flex items-center justify-center p-4 text-center">
          <div
            className={`w-full glass-modal p-3.5 ${
              m.round ? 'rounded-[28px]' : 'rounded-[24px]'
            }`}
            style={{ maxWidth: m.round ? m.roundModalMaxW : 260 }}
          >
          <p className="text-[13px] font-semibold text-white">
            Đuổi "{pendingKick.n}"?
          </p>
          <p className="text-[11px] text-zinc-300/80 mt-1 mb-3">
            Tạm cấm vào phòng trong 10 phút.
          </p>
          <div className="flex gap-2 w-full">
            <button
              type="button"
              onClick={() => setPendingKick(null)}
              className="flex-1 h-9 rounded-full glass-chip text-white text-[12px] font-semibold cursor-pointer active:scale-95"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                onKickUser(pendingKick.id, pendingKick.n);
                setPendingKick(null);
              }}
              className="flex-1 h-9 rounded-full bg-red-500 border border-red-200/50 glass-gloss text-white text-[12px] font-semibold cursor-pointer active:scale-95"
            >
              Đuổi
            </button>
          </div>
          </div>
        </div>
      )}
    </div>
  );
};
