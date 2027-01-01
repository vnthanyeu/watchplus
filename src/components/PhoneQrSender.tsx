import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection } from 'peerjs';
import {
  CheckCircle2,
  Link2,
  Loader2,
  Music,
  RefreshCw,
  Send,
  Upload,
  Watch,
} from 'lucide-react';
import { isSafeHttpUrl, PeerPayload } from '../hooks/useQrPeerSync';

interface PhoneQrSenderProps {
  targetPeerId: string;
  onExitSender: () => void;
}

type ConnStatus = 'connecting' | 'connected' | 'sending' | 'error';

export const PhoneQrSender: React.FC<PhoneQrSenderProps> = ({
  targetPeerId,
  onExitSender,
}) => {
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [feedback, setFeedback] = useState<string>('');
  const [sentItems, setSentItems] = useState<string[]>([]);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [reconnectTick, setReconnectTick] = useState(0);

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus('connecting');
    setFeedback('Đang kết nối tới đồng hồ...');

    const peer = new Peer();
    peerRef.current = peer;

    peer.on('open', () => {
      if (cancelled) return;
      const conn = peer.connect(targetPeerId, { reliable: true });
      connRef.current = conn;

      conn.on('open', () => {
        if (cancelled) return;
        setStatus('connected');
        setFeedback('Đã kết nối với đồng hồ 1chai65');
      });

      conn.on('data', (raw: unknown) => {
        if (cancelled || !raw || typeof raw !== 'object') return;
        const msg = raw as PeerPayload;
        if (msg.type === 'ack') {
          setFeedback(msg.message);
        }
      });

      conn.on('close', () => {
        if (!cancelled) {
          setStatus('error');
          setFeedback('Đã ngắt kết nối với đồng hồ');
        }
      });

      conn.on('error', () => {
        if (!cancelled) {
          setStatus('error');
          setFeedback('Không thể kết nối trực tiếp tới đồng hồ');
        }
      });
    });

    peer.on('error', () => {
      if (!cancelled) {
        setStatus('error');
        setFeedback('Lỗi kết nối WebRTC · Hãy kiểm tra mạng');
      }
    });

    return () => {
      cancelled = true;
      connRef.current?.close();
      peerRef.current?.destroy();
      connRef.current = null;
      peerRef.current = null;
    };
  }, [targetPeerId, reconnectTick]);

  const handleSendFiles = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    const conn = connRef.current;
    if (!files.length || !conn || !conn.open) {
      setFeedback('Chưa kết nối được với đồng hồ');
      return;
    }

    setStatus('sending');
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setFeedback(`Đang gửi (${i + 1}/${files.length}): ${f.name}`);
      try {
        const buf = await f.arrayBuffer();
        conn.send({
          type: 'audio-file',
          name: f.name,
          mime: f.type || 'audio/mpeg',
          data: buf,
        } satisfies PeerPayload);
        setSentItems((prev) => [f.name, ...prev].slice(0, 6));
      } catch {
        setFeedback(`Lỗi gửi file: ${f.name}`);
      }
    }
    setStatus('connected');
    setFeedback(`Đã bắn ${files.length} bài sang đồng hồ!`);
  }, []);

  const handleSendLink = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const conn = connRef.current;
      const trimmed = linkUrl.trim();
      if (!isSafeHttpUrl(trimmed)) {
        setFeedback('Vui lòng dán link http:// hoặc https:// hợp lệ');
        return;
      }
      if (!conn || !conn.open) {
        setFeedback('Chưa kết nối được với đồng hồ');
        return;
      }
      const title = linkTitle.trim() || undefined;
      conn.send({
        type: 'audio-link',
        url: trimmed,
        title,
      } satisfies PeerPayload);
      setSentItems((prev) => [title || trimmed, ...prev].slice(0, 6));
      setLinkUrl('');
      setLinkTitle('');
      setFeedback('Đã gửi link nhạc sang đồng hồ!');
    },
    [linkTitle, linkUrl],
  );

  const isConnected = status === 'connected' || status === 'sending';

  return (
    <div className="min-h-[100dvh] w-full bg-black text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl glass-surface p-5 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: 'linear-gradient(135deg, #2563eb, #00f5d4)',
                boxShadow: '0 0 18px rgba(0, 245, 212, 0.35)',
              }}
            >
              <Watch className="w-5 h-5 text-black" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base leading-tight truncate">
                Đồng bộ QR · 1chai65
              </h1>
              <p className="text-[11px] font-mono-num text-zinc-400 truncate">
                ID: {targetPeerId}
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 border ${
              isConnected
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : status === 'error'
                  ? 'bg-red-500/15 border-red-400/50 text-red-300'
                  : 'bg-sky-500/15 border-sky-400/50 text-sky-300'
            }`}
          >
            {status === 'connecting' || status === 'sending' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isConnected ? 'bg-emerald-400' : 'bg-red-400'
                }`}
              />
            )}
            <span>
              {status === 'connecting'
                ? 'Đang nối'
                : status === 'sending'
                  ? 'Đang gửi'
                  : status === 'connected'
                    ? 'Sẵn sàng'
                    : 'Lỗi nối'}
            </span>
          </span>
        </div>

        {/* Status feedback */}
        {feedback && (
          <div className="rounded-xl bg-black/45 border border-white/10 px-3 py-2 text-xs text-zinc-200 flex items-center justify-between gap-2">
            <span className="truncate">{feedback}</span>
            {status === 'error' && (
              <button
                type="button"
                onClick={() => setReconnectTick((t) => t + 1)}
                className="text-cyan-300 font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thử lại</span>
              </button>
            )}
          </div>
        )}

        {/* 1. Send Multiple MP3 / Audio Files */}
        <div className="rounded-2xl bg-black/40 border border-white/10 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Music className="w-4 h-4 text-[#00f5d4]" />
            <span>Chọn file nhạc từ điện thoại</span>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Chọn nhiều file MP3 / WAV / M4A để bắn thẳng sang đồng hồ và tự động phát ngay.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={handleSendFiles}
          />
          <button
            type="button"
            disabled={!isConnected || status === 'sending'}
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-11 rounded-full font-bold text-sm text-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] transition-transform"
            style={{
              background: 'linear-gradient(135deg, #2563eb 0%, #0ea5e9 50%, #00f5d4 100%)',
              boxShadow: '0 0 18px rgba(0, 245, 212, 0.35)',
            }}
          >
            <Upload className="w-4 h-4" />
            <span>Chọn &amp; Gửi nhiều file MP3</span>
          </button>
        </div>

        {/* 2. Send Online Audio Link */}
        <form
          onSubmit={handleSendLink}
          className="rounded-2xl bg-black/40 border border-white/10 p-4 space-y-2.5"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Link2 className="w-4 h-4 text-[#ff2e88]" />
            <span>Dán link nhạc online</span>
          </div>
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://... (link file mp3 / stream)"
            className="w-full h-10 rounded-xl bg-black/55 border border-white/15 px-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#ff2e88]"
          />
          <input
            type="text"
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
            placeholder="Tên bài hát (không bắt buộc)"
            className="w-full h-10 rounded-xl bg-black/55 border border-white/15 px-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#ff2e88]"
          />
          <button
            type="submit"
            disabled={!isConnected || !linkUrl.trim()}
            className="w-full h-10 rounded-full bg-[#ff2e88] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] shadow-[0_0_16px_rgba(255,46,136,0.42)]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gửi &amp; Phát ngay</span>
          </button>
        </form>

        {/* Sent history */}
        {sentItems.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-zinc-400">Đã gửi gần đây</p>
            <ul className="space-y-1 max-h-28 watch-scroll">
              {sentItems.map((item, idx) => (
                <li
                  key={`${item}-${idx}`}
                  className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-lg px-2.5 py-1.5 flex items-center gap-2 truncate"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={onExitSender}
          className="w-full h-9 rounded-xl bg-zinc-900 border border-white/10 text-zinc-300 text-xs font-semibold cursor-pointer hover:text-white"
        >
          Mở giao diện đồng hồ
        </button>
      </div>
    </div>
  );
};
