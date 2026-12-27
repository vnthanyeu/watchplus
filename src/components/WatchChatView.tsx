import React, { useEffect, useRef, useState } from 'react';
import {
  Crown,
  MessageCircle,
  Mic,
  Pause,
  Play,
  Send,
  Smile,
  UserPen,
  Users,
  X,
} from 'lucide-react';
import { useWatchMetrics } from '../context/WatchMetricsContext';
import {
  ChatConnectionStatus,
  ChatEntry,
  ChatUser,
  PmThread,
} from '../types/music';
import { EMO_LIST, nickColor, parseEmoticons } from '../utils/chatUtils';

const MAX_VOICE_SEC = 15;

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
  onSend: (text: string) => boolean;
  onSendVoice: (dataUrl: string, durationSec: number) => boolean;
  onChangeNick: (nick: string) => boolean;
  onOpenPM: (id: string, name: string) => void;
  onClosePM: (id: string) => void;
  onSelectThread: (id: string) => void;
  onKickUser: (id: string, name: string) => void;
  onToast: (msg: string) => void;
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
  playingKey: string | null;
  onPlayVoice: (key: string, url: string) => void;
}

const VoiceBubble: React.FC<VoiceBubbleProps> = ({
  entryKey,
  voiceUrl,
  durationSec,
  playingKey,
  onPlayVoice,
}) => {
  const active = playingKey === entryKey;
  const durLabel = `0:${String(Math.max(1, Math.round(durationSec))).padStart(2, '0')}`;
  return (
    <button
      type="button"
      onClick={() => onPlayVoice(entryKey, voiceUrl)}
      className="mt-1 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 active:scale-[0.98] transition cursor-pointer w-full max-w-[190px]"
    >
      <span
        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
          active ? 'bg-cyan-400 text-black' : 'bg-[#ff2e88] text-white'
        }`}
      >
        {active ? (
          <Pause className="w-3 h-3 fill-current" />
        ) : (
          <Play className="w-3 h-3 fill-current ml-0.5" />
        )}
      </span>
      <span className="flex items-center gap-[2px] flex-1 h-4 overflow-hidden">
        {[5, 11, 8, 14, 9, 13, 6, 12, 8, 10, 6, 9].map((h, i) => (
          <span
            key={i}
            className={`w-[2px] rounded-full ${
              active ? 'bg-cyan-400 eq-bar' : 'bg-white/45'
            }`}
            style={{
              height: h,
              animationDelay: active ? `${(i % 5) * 0.12}s` : undefined,
            }}
          />
        ))}
      </span>
      <span className="font-mono-num text-[10px] text-zinc-300 shrink-0">
        {durLabel}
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
  onSend,
  onSendVoice,
  onChangeNick,
  onOpenPM,
  onClosePM,
  onSelectThread,
  onKickUser,
  onToast,
}) => {
  const m = useWatchMetrics();
  const [draft, setDraft] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
  const [showNickModal, setShowNickModal] = useState(false);
  const [nickInput, setNickInput] = useState(myNick);
  const [pendingKick, setPendingKick] = useState<ChatUser | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelRecRef = useRef(false);
  const recStartRef = useRef(0);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Voice playback state
  const [playingVoiceKey, setPlayingVoiceKey] = useState<string | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);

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

  const cleanupStream = () => {
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    setRecording(false);
    setRecSec(0);
  };

  useEffect(() => {
    return () => {
      cancelRecRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupStream();
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current = null;
      }
    };
  }, []);

  const stopRecording = (cancel: boolean) => {
    cancelRecRef.current = cancel;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupStream();
      }
    } else {
      cleanupStream();
    }
  };

  const startRecording = async () => {
    if (recording) {
      stopRecording(false);
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onToast('Thiết bị không hỗ trợ ghi âm');
      return;
    }

    setShowEmoji(false);
    setShowUsers(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = mimeCandidates.find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 16000,
      });

      chunksRef.current = [];
      cancelRecRef.current = false;
      recStartRef.current = Date.now();
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const shouldCancel = cancelRecRef.current;
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recStartRef.current) / 1000),
        );
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        cleanupStream();

        if (shouldCancel || blob.size === 0) return;

        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (dataUrl) {
            onSendVoice(dataUrl, elapsedSec);
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setRecording(true);
      setRecSec(0);

      recTimerRef.current = setInterval(() => {
        const sec = Math.floor((Date.now() - recStartRef.current) / 1000);
        setRecSec(sec);
        if (sec >= MAX_VOICE_SEC) {
          stopRecording(false);
        }
      }, 250);
    } catch {
      cleanupStream();
      onToast('Không có quyền micro');
    }
  };

  const handlePlayVoice = (key: string, url: string) => {
    if (playingVoiceKey === key && voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      setPlayingVoiceKey(null);
      return;
    }

    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
    }

    const audio = new Audio(url);
    voiceAudioRef.current = audio;
    setPlayingVoiceKey(key);
    audio.onended = () => setPlayingVoiceKey(null);
    audio.onerror = () => {
      setPlayingVoiceKey(null);
      onToast('Không phát được tin nhắn thoại');
    };
    audio.play().catch(() => {
      setPlayingVoiceKey(null);
      onToast('Không phát được tin nhắn thoại');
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

  const btnSize = m.tier === 'micro' ? 30 : m.tier === 'large' ? 40 : 34;
  const emojiCols = m.tier === 'micro' ? 5 : m.tier === 'large' ? 7 : 6;

  return (
    <div
      className="relative flex flex-col h-full w-full"
      style={{ paddingLeft: m.padX, paddingRight: m.padX }}
      data-no-swipe="true"
    >
      {/* Compact Chat Header */}
      <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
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
            style={{ fontSize: m.tier === 'micro' ? 11 : m.tier === 'large' ? 13.5 : 12 }}
          >
            {activePm ? activePm.name : 'Phòng chat'}
          </span>
          {isAdmin && (
            <Crown className="w-3 h-3 text-amber-300 shrink-0" aria-label="Admin" />
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNickInput(myNick);
              setShowNickModal(true);
            }}
            aria-label="Đổi tên hiển thị"
            title={`Tên: ${myNick}`}
            className="w-7 h-7 rounded-lg bg-zinc-900 text-zinc-300 flex items-center justify-center active:scale-95 cursor-pointer"
          >
            <UserPen className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEmoji(false);
              setShowUsers((v) => !v);
            }}
            aria-label="Danh sách đang online"
            className={`h-7 px-2 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer font-mono-num ${
              showUsers
                ? 'bg-purple-600 text-white'
                : 'bg-zinc-900 text-purple-300'
            }`}
          >
            <Users className="w-3 h-3" />
            <span>{onlineUsers.length}</span>
          </button>
        </div>
      </div>

      {/* PM Thread Tabs (only rendered when PM threads exist) */}
      {threadList.length > 0 && (
        <div className="flex items-center gap-1 py-1 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => onSelectThread('room')}
            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
              activeThread === 'room'
                ? 'bg-purple-600 text-white'
                : 'bg-zinc-900 text-zinc-400'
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
                  : 'bg-zinc-900 text-zinc-300'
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
              className={`leading-snug break-words px-2 py-1 rounded-xl ${
                entry.mine
                  ? 'bg-purple-500/20 text-white'
                  : 'bg-zinc-900/80 text-zinc-200'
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
                {entry.kind === 'msg' && (
                  <span>
                    <RichMessageText text={entry.text} />
                  </span>
                )}
              </div>

              {entry.kind === 'voice' && entry.voiceUrl && (
                <VoiceBubble
                  entryKey={entry.key}
                  voiceUrl={entry.voiceUrl}
                  durationSec={entry.voiceDur ?? 1}
                  playingKey={playingVoiceKey}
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
          className="mb-1 max-h-28 watch-scroll grid gap-1 p-1.5 rounded-xl bg-zinc-950 border border-white/15 shrink-0"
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

      {/* Composer / Live Voice Recorder Bar */}
      {recording ? (
        <div className="flex items-center gap-1.5 pt-1 pb-0.5 shrink-0">
          <button
            type="button"
            onClick={() => stopRecording(true)}
            aria-label="Hủy ghi âm"
            title="Hủy"
            className="rounded-xl bg-zinc-800 text-zinc-200 flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
            style={{ width: btnSize, height: btnSize }}
          >
            <X className="w-4 h-4" />
          </button>

          <div
            className="flex-1 min-w-0 px-2.5 rounded-xl bg-red-500/15 border border-red-500/50 flex items-center justify-between text-red-300 font-mono-num"
            style={{ height: btnSize, fontSize: m.bodyPx }}
          >
            <span className="flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
              <span>Đang ghi</span>
            </span>
            <span className="shrink-0">
              {`0:${String(recSec).padStart(2, '0')} / 0:${MAX_VOICE_SEC}`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => stopRecording(false)}
            aria-label="Gửi ghi âm"
            title="Dừng và gửi"
            className="rounded-xl bg-[#ff2e88] text-white flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
            style={{ width: btnSize, height: btnSize }}
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-1 pt-1 pb-0.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              setShowUsers(false);
              setShowEmoji((v) => !v);
            }}
            aria-label="Chọn biểu tượng cảm xúc"
            className={`rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
              showEmoji ? 'bg-purple-600 text-white' : 'bg-zinc-900 text-zinc-300'
            }`}
            style={{ width: btnSize, height: btnSize }}
          >
            <Smile className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>

          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={300}
            placeholder={activePm ? `Nhắn ${activePm.name}...` : 'Nhắn tin...'}
            className="flex-1 min-w-0 px-2 rounded-xl bg-zinc-900 border border-white/10 text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
            style={{ height: btnSize, fontSize: m.bodyPx }}
          />

          {draft.trim() ? (
            <button
              type="submit"
              aria-label="Gửi tin nhắn"
              className="rounded-xl bg-[#ff2e88] text-white flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
              style={{ width: btnSize, height: btnSize }}
            >
              <Send className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              aria-label="Gửi tin nhắn thoại"
              title="Chạm để ghi âm (tối đa 15 giây)"
              className="rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
              style={{ width: btnSize, height: btnSize }}
            >
              <Mic className={m.tier === 'micro' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            </button>
          )}
        </form>
      )}

      {/* Online Users Overlay Sheet */}
      {showUsers && (
        <div className="absolute inset-0 z-20 bg-black/95 flex flex-col p-3 rounded-2xl">
          <div className="flex items-center justify-between pb-2 border-b border-white/10 shrink-0">
            <span className="text-[12px] font-bold text-white">
              Đang online ({onlineUsers.length})
            </span>
            <button
              type="button"
              onClick={() => setShowUsers(false)}
              aria-label="Đóng"
              className="w-7 h-7 rounded-lg bg-zinc-800 text-zinc-300 flex items-center justify-center cursor-pointer"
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
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-zinc-900"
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
      )}

      {/* Nickname Edit Modal */}
      {showNickModal && (
        <div className="absolute inset-0 z-30 bg-black/95 flex flex-col items-center justify-center p-4 rounded-2xl">
          <form onSubmit={handleSaveNick} className="w-full space-y-3">
            <div className="text-center">
              <p className="text-[13px] font-bold text-white">Tên hiển thị</p>
              <p className="text-[10.5px] text-zinc-400">Tối đa 16 ký tự</p>
            </div>
            <input
              type="text"
              value={nickInput}
              onChange={(e) => setNickInput(e.target.value)}
              maxLength={16}
              autoFocus
              className="w-full h-10 px-3 rounded-xl bg-zinc-900 border border-white/15 text-[13px] text-white text-center focus:outline-none focus:border-purple-400"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowNickModal(false)}
                className="flex-1 h-9 rounded-xl bg-zinc-800 text-zinc-200 text-[12px] font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="flex-1 h-9 rounded-xl bg-purple-600 text-white text-[12px] font-semibold cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Kick Confirmation Modal */}
      {pendingKick && (
        <div className="absolute inset-0 z-40 bg-black/95 flex flex-col items-center justify-center p-4 text-center rounded-2xl">
          <p className="text-[13px] font-semibold text-white">
            Đuổi "{pendingKick.n}"?
          </p>
          <p className="text-[11px] text-zinc-400 mt-1 mb-3">
            Tạm cấm vào phòng trong 10 phút.
          </p>
          <div className="flex gap-2 w-full">
            <button
              type="button"
              onClick={() => setPendingKick(null)}
              className="flex-1 h-9 rounded-xl bg-zinc-800 text-white text-[12px] font-semibold cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => {
                onKickUser(pendingKick.id, pendingKick.n);
                setPendingKick(null);
              }}
              className="flex-1 h-9 rounded-xl bg-red-600 text-white text-[12px] font-semibold cursor-pointer"
            >
              Đuổi
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
