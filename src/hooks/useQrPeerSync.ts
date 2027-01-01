import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection } from 'peerjs';

export type QrPeerStatus =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'connected'
  | 'receiving'
  | 'error';

export type PeerPayload =
  | {
      type: 'audio-file';
      name: string;
      mime: string;
      data: ArrayBuffer | Uint8Array;
    }
  | {
      type: 'audio-link';
      url: string;
      title?: string;
    }
  | {
      type: 'ack';
      message: string;
    };

function makePeerId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `w1c65-${rand}`;
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface UseQrPeerSyncOptions {
  active: boolean;
  onReceiveFiles: (files: File[]) => void;
  onReceiveLink: (url: string, title?: string) => void;
  onToast: (msg: string) => void;
}

export function useQrPeerSync({
  active,
  onReceiveFiles,
  onReceiveLink,
  onToast,
}: UseQrPeerSyncOptions) {
  const [peerId, setPeerId] = useState<string>('');
  const [status, setStatus] = useState<QrPeerStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastReceived, setLastReceived] = useState<string>('');
  const [nonce, setNonce] = useState(0);

  const peerRef = useRef<Peer | null>(null);
  const onReceiveFilesRef = useRef(onReceiveFiles);
  const onReceiveLinkRef = useRef(onReceiveLink);
  const onToastRef = useRef(onToast);

  onReceiveFilesRef.current = onReceiveFiles;
  onReceiveLinkRef.current = onReceiveLink;
  onToastRef.current = onToast;

  const destroyPeer = useCallback(() => {
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // ignore
      }
      peerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!active) {
      return;
    }
    if (peerRef.current && !peerRef.current.destroyed) {
      return;
    }

    let cancelled = false;
    const nextId = makePeerId();
    setPeerId(nextId);
    setStatus('initializing');
    setErrorMsg('');

    try {
      const peer = new Peer(nextId);
      peerRef.current = peer;

      peer.on('open', (openedId) => {
        if (cancelled) return;
        setPeerId(openedId);
        setStatus('ready');
      });

      peer.on('connection', (conn: DataConnection) => {
        if (cancelled) return;
        setStatus('connected');
        onToastRef.current('Điện thoại đã kết nối QR');

        conn.on('data', (raw: unknown) => {
          if (cancelled || !raw || typeof raw !== 'object') return;
          const msg = raw as PeerPayload;

          if (msg.type === 'audio-file' && msg.data) {
            setStatus('receiving');
            try {
              const bytes =
                msg.data instanceof ArrayBuffer
                  ? msg.data
                  : msg.data instanceof Uint8Array
                    ? new Uint8Array(msg.data).buffer
                    : null;
              if (!bytes) return;
              const safeName = (msg.name || `track-${Date.now()}.mp3`).slice(0, 120);
              const safeMime =
                msg.mime && msg.mime.startsWith('audio/') ? msg.mime : 'audio/mpeg';
              const blob = new Blob([bytes], { type: safeMime });
              const file = new File([blob], safeName, { type: safeMime });
              onReceiveFilesRef.current([file]);
              setLastReceived(safeName);
              setStatus('connected');
              onToastRef.current(`Đã nhận: ${safeName}`);
              try {
                conn.send({ type: 'ack', message: `Đang phát: ${safeName}` } satisfies PeerPayload);
              } catch {
                // ignore ack send error
              }
            } catch {
              setStatus('error');
              setErrorMsg('Không thể đọc file âm thanh');
            }
            return;
          }

          if (msg.type === 'audio-link' && typeof msg.url === 'string') {
            if (!isSafeHttpUrl(msg.url)) {
              try {
                conn.send({ type: 'ack', message: 'Link không hợp lệ' } satisfies PeerPayload);
              } catch {
                // ignore
              }
              return;
            }
            const cleanTitle = msg.title?.trim().slice(0, 80);
            onReceiveLinkRef.current(msg.url.trim(), cleanTitle);
            setLastReceived(cleanTitle || msg.url.trim());
            setStatus('connected');
            onToastRef.current('Đã nhận link nhạc từ điện thoại');
            try {
              conn.send({
                type: 'ack',
                message: `Đang phát: ${cleanTitle || 'Link nhạc online'}`,
              } satisfies PeerPayload);
            } catch {
              // ignore
            }
          }
        });

        conn.on('close', () => {
          if (!cancelled) setStatus('ready');
        });
      });

      peer.on('error', (err) => {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg(err?.type === 'network' ? 'Lỗi mạng WebRTC' : 'Không kết nối được PeerJS');
      });
    } catch {
      if (!cancelled) {
        setStatus('error');
        setErrorMsg('Thiết bị không hỗ trợ WebRTC');
      }
    }

    return () => {
      cancelled = true;
    };
  }, [active, nonce]);

  useEffect(() => {
    return () => destroyPeer();
  }, [destroyPeer]);

  const regeneratePeer = useCallback(() => {
    destroyPeer();
    setPeerId('');
    setLastReceived('');
    setErrorMsg('');
    setNonce((n) => n + 1);
  }, [destroyPeer]);

  const shareUrl =
    peerId && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?sendTo=${encodeURIComponent(peerId)}`
      : '';

  return {
    peerId,
    shareUrl,
    status,
    errorMsg,
    lastReceived,
    regeneratePeer,
  };
}
