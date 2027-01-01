import { useCallback, useEffect, useRef, useState } from 'react';
import { AccentColor, BgEffect } from '../types/music';

export interface RoomSyncPayload {
  isPlaying?: boolean;
  songIndex?: number;
  progressRatio?: number;
  bgEffect?: BgEffect;
  accentColor?: AccentColor;
}

export interface RoomSnapshot extends RoomSyncPayload {
  roomId: string;
  hostId: string;
  updatedAt: number;
  updatedBy: string;
}

type ChannelMessage =
  | {
      type: 'join' | 'ping' | 'pong' | 'leave';
      roomId: string;
      senderId: string;
      ts: number;
    }
  | {
      type: 'sync';
      roomId: string;
      senderId: string;
      ts: number;
      payload: RoomSyncPayload;
    }
  | {
      type: 'state';
      roomId: string;
      senderId: string;
      ts: number;
      snapshot: RoomSnapshot;
    };

const CHANNEL_NAME = 'chai65-listen-together';
const MY_CODE_SESSION_KEY = 'chai65-my-room-code';
const CLIENT_ID_SESSION_KEY = 'chai65-listen-client-id';

function roomStorageKey(roomId: string) {
  return `chai65-room-state-${roomId}`;
}

function generateFourDigitCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function getOrCreateSessionCode(): string {
  try {
    const existing = sessionStorage.getItem(MY_CODE_SESSION_KEY);
    if (existing && /^\d{4}$/.test(existing)) return existing;
    const code = generateFourDigitCode();
    sessionStorage.setItem(MY_CODE_SESSION_KEY, code);
    return code;
  } catch {
    return generateFourDigitCode();
  }
}

function getOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_SESSION_KEY);
    if (existing) return existing;
    const id = `c-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(CLIENT_ID_SESSION_KEY, id);
    return id;
  } catch {
    return `c-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readSnapshot(roomId: string): RoomSnapshot | null {
  try {
    const raw = localStorage.getItem(roomStorageKey(roomId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomSnapshot;
    if (parsed && parsed.roomId === roomId) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSnapshot(snapshot: RoomSnapshot) {
  try {
    localStorage.setItem(roomStorageKey(snapshot.roomId), JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }
}

interface UseListenTogetherOptions {
  getCurrentState: () => RoomSyncPayload;
  onRemoteSync: (payload: RoomSyncPayload) => void;
  onToast: (msg: string) => void;
}

export function useListenTogether({
  getCurrentState,
  onRemoteSync,
  onToast,
}: UseListenTogetherOptions) {
  const [myRoomCode] = useState<string>(getOrCreateSessionCode);
  const [clientId] = useState<string>(getOrCreateClientId);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [isHost, setIsHost] = useState<boolean>(true);
  const [peerIds, setPeerIds] = useState<string[]>([]);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const activeRoomRef = useRef<string | null>(null);
  const myRoomCodeRef = useRef<string>(myRoomCode);
  const clientIdRef = useRef<string>(clientId);
  const getCurrentStateRef = useRef(getCurrentState);
  const onRemoteSyncRef = useRef(onRemoteSync);
  const onToastRef = useRef(onToast);

  activeRoomRef.current = activeRoomId;
  myRoomCodeRef.current = myRoomCode;
  clientIdRef.current = clientId;
  getCurrentStateRef.current = getCurrentState;
  onRemoteSyncRef.current = onRemoteSync;
  onToastRef.current = onToast;

  const post = useCallback((msg: ChannelMessage) => {
    try {
      channelRef.current?.postMessage(msg);
    } catch {
      // ignore if channel unsupported/closed
    }
  }, []);

  const addPeer = useCallback((id: string) => {
    if (!id || id === clientIdRef.current) return;
    setPeerIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const removePeer = useCallback((id: string) => {
    setPeerIds((prev) => prev.filter((p) => p !== id));
  }, []);

  const saveAndBroadcast = useCallback(
    (roomId: string, payload: RoomSyncPayload) => {
      const prev = readSnapshot(roomId);
      const next: RoomSnapshot = {
        ...(prev ?? {
          roomId,
          hostId: clientIdRef.current,
          updatedAt: Date.now(),
          updatedBy: clientIdRef.current,
        }),
        ...payload,
        roomId,
        updatedAt: Date.now(),
        updatedBy: clientIdRef.current,
      };
      writeSnapshot(next);
      post({
        type: 'sync',
        roomId,
        senderId: clientIdRef.current,
        ts: next.updatedAt,
        payload,
      });
    },
    [post],
  );

  // Wire BroadcastChannel + localStorage fallback for cross-tab/window sync
  useEffect(() => {
    const handleMessage = (msg: ChannelMessage | null | undefined) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.senderId === clientIdRef.current) return;

      const currentRoom = activeRoomRef.current ?? myRoomCodeRef.current;

      if (msg.type === 'join') {
        // Respond if another tab joined our active room or our auto-generated host code
        if (msg.roomId === activeRoomRef.current || msg.roomId === myRoomCodeRef.current) {
          const targetRoom = msg.roomId;
          if (!activeRoomRef.current) {
            setActiveRoomId(targetRoom);
            activeRoomRef.current = targetRoom;
            setIsHost(true);
          }
          addPeer(msg.senderId);
          const snapshot: RoomSnapshot = {
            ...getCurrentStateRef.current(),
            roomId: targetRoom,
            hostId: clientIdRef.current,
            updatedAt: Date.now(),
            updatedBy: clientIdRef.current,
          };
          writeSnapshot(snapshot);
          post({
            type: 'state',
            roomId: targetRoom,
            senderId: clientIdRef.current,
            ts: snapshot.updatedAt,
            snapshot,
          });
          post({
            type: 'pong',
            roomId: targetRoom,
            senderId: clientIdRef.current,
            ts: Date.now(),
          });
          onToastRef.current('Bạn bè đã tham gia phòng nghe chung');
        }
        return;
      }

      if (msg.roomId !== currentRoom) return;

      if (msg.type === 'ping') {
        if (activeRoomRef.current === msg.roomId) {
          addPeer(msg.senderId);
          post({
            type: 'pong',
            roomId: msg.roomId,
            senderId: clientIdRef.current,
            ts: Date.now(),
          });
        }
        return;
      }

      if (msg.type === 'pong') {
        if (activeRoomRef.current === msg.roomId) {
          addPeer(msg.senderId);
        }
        return;
      }

      if (msg.type === 'leave') {
        removePeer(msg.senderId);
        return;
      }

      if (msg.type === 'state' && activeRoomRef.current === msg.roomId) {
        addPeer(msg.senderId);
        const { isPlaying, songIndex, progressRatio, bgEffect, accentColor } =
          msg.snapshot;
        onRemoteSyncRef.current({
          isPlaying,
          songIndex,
          progressRatio,
          bgEffect,
          accentColor,
        });
        return;
      }

      if (msg.type === 'sync' && activeRoomRef.current === msg.roomId) {
        addPeer(msg.senderId);
        onRemoteSyncRef.current(msg.payload);
      }
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = (ev: MessageEvent<ChannelMessage>) => handleMessage(ev.data);
        channelRef.current = bc;
      } catch {
        bc = null;
      }
    }

    const onStorage = (e: StorageEvent) => {
      const room = activeRoomRef.current;
      if (!room || e.key !== roomStorageKey(room) || !e.newValue) return;
      try {
        const snapshot = JSON.parse(e.newValue) as RoomSnapshot;
        if (!snapshot || snapshot.updatedBy === clientIdRef.current) return;
        addPeer(snapshot.updatedBy);
        onRemoteSyncRef.current({
          isPlaying: snapshot.isPlaying,
          songIndex: snapshot.songIndex,
          progressRatio: snapshot.progressRatio,
          bgEffect: snapshot.bgEffect,
          accentColor: snapshot.accentColor,
        });
      } catch {
        // ignore invalid json
      }
    };

    const onBeforeUnload = () => {
      if (activeRoomRef.current) {
        post({
          type: 'leave',
          roomId: activeRoomRef.current,
          senderId: clientIdRef.current,
          ts: Date.now(),
        });
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (bc) {
        bc.close();
        channelRef.current = null;
      }
    };
  }, [addPeer, post, removePeer]);

  const startHostRoom = useCallback(() => {
    const code = myRoomCodeRef.current;
    setActiveRoomId(code);
    activeRoomRef.current = code;
    setIsHost(true);
    const snapshot: RoomSnapshot = {
      ...getCurrentStateRef.current(),
      roomId: code,
      hostId: clientIdRef.current,
      updatedAt: Date.now(),
      updatedBy: clientIdRef.current,
    };
    writeSnapshot(snapshot);
    post({
      type: 'ping',
      roomId: code,
      senderId: clientIdRef.current,
      ts: Date.now(),
    });
  }, [post]);

  const joinRoom = useCallback(
    (rawCode: string): boolean => {
      const cleaned = rawCode.replace(/\D/g, '').slice(0, 4);
      if (cleaned.length !== 4) {
        onToastRef.current('Vui lòng nhập đủ 4 chữ số');
        return false;
      }
      if (activeRoomRef.current && activeRoomRef.current !== cleaned) {
        post({
          type: 'leave',
          roomId: activeRoomRef.current,
          senderId: clientIdRef.current,
          ts: Date.now(),
        });
      }
      setPeerIds([]);
      setActiveRoomId(cleaned);
      activeRoomRef.current = cleaned;
      setIsHost(cleaned === myRoomCodeRef.current);

      const stored = readSnapshot(cleaned);
      if (stored && stored.updatedBy !== clientIdRef.current) {
        onRemoteSyncRef.current({
          isPlaying: stored.isPlaying,
          songIndex: stored.songIndex,
          progressRatio: stored.progressRatio,
          bgEffect: stored.bgEffect,
          accentColor: stored.accentColor,
        });
      }

      post({
        type: 'join',
        roomId: cleaned,
        senderId: clientIdRef.current,
        ts: Date.now(),
      });
      onToastRef.current(`Đã vào phòng ${cleaned}`);
      return true;
    },
    [post],
  );

  const leaveRoom = useCallback(() => {
    const prevRoom = activeRoomRef.current;
    if (prevRoom) {
      post({
        type: 'leave',
        roomId: prevRoom,
        senderId: clientIdRef.current,
        ts: Date.now(),
      });
    }
    setActiveRoomId(null);
    activeRoomRef.current = null;
    setPeerIds([]);
    setIsHost(true);
    onToastRef.current('Đã rời phòng nghe chung');
  }, [post]);

  const emitSync = useCallback(
    (payload: RoomSyncPayload) => {
      const room = activeRoomRef.current;
      if (!room) return;
      saveAndBroadcast(room, payload);
    },
    [saveAndBroadcast],
  );

  const copyRoomCode = useCallback(async () => {
    const code = activeRoomRef.current ?? myRoomCodeRef.current;
    const text = `Nghe chung 1chai65 Watch · Mã phòng: ${code}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        throw new Error('no clipboard');
      }
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        onToastRef.current(text);
        return false;
      }
    }
    if (!activeRoomRef.current) {
      startHostRoom();
    }
    onToastRef.current(`Đã sao chép mã phòng: ${code}`);
    return true;
  }, [startHostRoom]);

  return {
    myRoomCode,
    activeRoomId,
    isRoomActive: Boolean(activeRoomId),
    isHost,
    peerCount: peerIds.length,
    isPeerConnected: peerIds.length > 0,
    startHostRoom,
    joinRoom,
    leaveRoom,
    emitSync,
    copyRoomCode,
  };
}
