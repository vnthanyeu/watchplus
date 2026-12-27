import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChatConnectionStatus,
  ChatEntry,
  ChatUser,
  PmThread,
} from '../types/music';
import {
  ADMIN_CHECK,
  BAN_MS,
  CHAT_URL,
  CHAT_WINDOW_MS,
  FIREBASE_DB_URL,
  lsGet,
  lsSet,
  sha256,
} from '../utils/chatUtils';

interface UseChatOptions {
  active: boolean;
  onToast: (msg: string) => void;
}

const VOICE_MAX_CHARS = 800000;
const VOICE_BARS = 28;
const VOICE_DATA_RE = /^data:audio\/[\w.+-]+(;[\w=.,+-]+)*;base64,/;

interface RawChatPayload {
  t?: string;
  id?: string;
  u?: string;
  m?: string;
  a?: string;
  d?: number;
  w?: string;
  dur?: number;
  ad?: number | boolean;
  to?: string;
  tn?: string;
  tid?: string;
  k?: string;
  ts?: number;
}

function parseVoicePayload(
  p: RawChatPayload,
): { a: string; d: number; w: string } | null {
  if (
    typeof p.a !== 'string' ||
    p.a.length > VOICE_MAX_CHARS ||
    !VOICE_DATA_RE.test(p.a.slice(0, 100))
  ) {
    return null;
  }
  const rawDur =
    typeof p.d === 'number' || typeof p.d === 'string'
      ? Number(p.d)
      : Number(p.dur);
  return {
    a: p.a,
    d: Math.min(120, Math.max(0, Number.isFinite(rawDur) ? rawDur : 0)),
    w: String(p.w || '')
      .replace(/[^1-9]/g, '')
      .slice(0, VOICE_BARS),
  };
}

export function useChat({ active, onToast }: UseChatOptions) {
  const myIdRef = useRef<string>('');
  if (!myIdRef.current) {
    const existing = lsGet('chai65-chat-id');
    const created =
      existing || Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    lsSet('chai65-chat-id', created);
    myIdRef.current = created;
  }

  const [myNick, setMyNick] = useState<string>(() => {
    return (
      lsGet('chai65-chat-nick') ||
      `Khách${100 + Math.floor(Math.random() * 900)}`
    );
  });

  const [adminToken, setAdminToken] = useState<string>(() => {
    const saved = lsGet('chai65-admin-token');
    return saved && sha256(saved) === ADMIN_CHECK ? saved : '';
  });

  const [status, setStatus] = useState<ChatConnectionStatus>('idle');
  const [roomEntries, setRoomEntries] = useState<ChatEntry[]>([]);
  const [pmThreads, setPmThreads] = useState<Record<string, PmThread>>({});
  const [activeThread, setActiveThread] = useState<string>('room');
  const [onlineUsers, setOnlineUsers] = useState<ChatUser[]>([]);
  const [roomUnread, setRoomUnread] = useState(0);

  const myNickRef = useRef(myNick);
  const adminTokenRef = useRef(adminToken);
  const activeRef = useRef(active);
  const activeThreadRef = useRef(activeThread);
  myNickRef.current = myNick;
  adminTokenRef.current = adminToken;
  activeRef.current = active;
  activeThreadRef.current = activeThread;

  const esRef = useRef<EventSource | null>(null);
  const beatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const openedAtRef = useRef(0);
  const lastSendRef = useRef(0);
  const seenRef = useRef<Set<string>>(new Set());
  const usersMapRef = useRef<Map<string, ChatUser>>(new Map());
  const kickedRef = useRef<Map<string, number>>(new Map());

  const banUntil = () => Number(lsGet('chai65-kick-until')) || 0;

  const getOnlineList = useCallback(() => {
    const limit = Date.now() - 100000;
    const list: ChatUser[] = [];
    usersMapRef.current.forEach((u) => {
      if (u.t > limit) list.push(u);
    });
    const myId = myIdRef.current;
    list.sort((a, b) =>
      a.id === myId ? -1 : b.id === myId ? 1 : a.n.localeCompare(b.n),
    );
    return list;
  }, []);

  const chatSend = useCallback((obj: Record<string, unknown>) => {
    if (FIREBASE_DB_URL.includes('YOUR-PROJECT')) {
      return Promise.reject(new Error('Chưa cấu hình URL Firebase'));
    }
    const myId = myIdRef.current;
    const body = {
      ...obj,
      id: myId,
      u: myNickRef.current,
      ...(adminTokenRef.current ? { ad: 1 } : {}),
      ts: { '.sv': 'timestamp' },
    };
    const t = obj.t as string;
    const isState = t === 'join' || t === 'presence' || t === 'leave';
    const url = isState ? `${CHAT_URL}/s_${myId}.json` : `${CHAT_URL}.json`;
    return fetch(url, {
      method: isState ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    }).then((r) => {
      if (r.ok) return r;
      throw new Error(
        r.status === 401
          ? 'Firebase từ chối (401)'
          : r.status === 404
            ? 'Sai URL Firebase (404)'
            : `Lỗi HTTP ${r.status}`,
      );
    });
  }, []);

  const appendRoom = useCallback((entry: ChatEntry) => {
    setRoomEntries((prev) => {
      const next = [...prev, entry];
      return next.length > 160 ? next.slice(next.length - 160) : next;
    });
  }, []);

  const appendSystemHere = useCallback(
    (text: string) => {
      const entry: ChatEntry = {
        key: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'sys',
        text,
        timeMs: Date.now(),
      };
      const thread = activeThreadRef.current;
      if (thread === 'room') {
        appendRoom(entry);
      } else {
        setPmThreads((prev) => {
          const t = prev[thread];
          if (!t) return prev;
          return {
            ...prev,
            [thread]: { ...t, entries: [...t.entries, entry].slice(-120) },
          };
        });
      }
    },
    [appendRoom],
  );

  const syncOnline = useCallback(() => {
    const list = getOnlineList();
    setOnlineUsers(list);

    // Resolve duplicate nickname if someone with a lower ID joined earlier
    const myId = myIdRef.current;
    const q = myNickRef.current.toLowerCase();
    const dup = list.some(
      (u) => u.id !== myId && u.n.toLowerCase() === q && u.id < myId,
    );
    if (dup && activeRef.current) {
      let nextNick = '';
      let attempts = 0;
      do {
        nextNick =
          myNickRef.current.slice(0, 12) + Math.floor(100 + Math.random() * 900);
        attempts += 1;
      } while (
        attempts < 20 &&
        list.some((u) => u.id !== myId && u.n.toLowerCase() === nextNick.toLowerCase())
      );
      setMyNick(nextNick);
      myNickRef.current = nextNick;
      lsSet('chai65-chat-nick', nextNick);
      usersMapRef.current.set(myId, {
        id: myId,
        n: nextNick,
        t: Date.now(),
        ad: Boolean(adminTokenRef.current),
      });
      chatSend({ t: 'presence' }).catch(() => {});
      onToast(`Tên bị trùng, đổi thành "${nextNick}"`);
    }
  }, [chatSend, getOnlineList, onToast]);

  const disconnect = useCallback(() => {
    if (beatRef.current) {
      clearInterval(beatRef.current);
      beatRef.current = null;
    }
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    setStatus('idle');
  }, []);

  const handlePayload = useCallback(
    (key: string, p: RawChatPayload, tMs: number) => {
      const myId = myIdRef.current;
      const live = tMs >= openedAtRef.current - 3000;
      const uid = String(p.id || '').slice(0, 40);
      const uname = String(p.u || '').slice(0, 16);
      if (!uid || !uname) return;

      if (p.t === 'kick') {
        if (sha256(String(p.k || '')) !== ADMIN_CHECK) return;
        const tid = String(p.tid || '').slice(0, 40);
        const tn = String(p.tn || '?').slice(0, 16);
        if (!tid) return;
        kickedRef.current.set(tid, tMs + BAN_MS);
        usersMapRef.current.delete(tid);
        if (live) {
          appendRoom({
            key: `kick-${key}-${Date.now()}`,
            kind: 'sys',
            text: `${tn} đã bị admin đuổi khỏi phòng`,
            timeMs: tMs,
          });
        }
        if (tid === myId && live) {
          lsSet('chai65-kick-until', String(tMs + BAN_MS));
          disconnect();
          onToast('Bạn đã bị admin đuổi khỏi phòng chat');
        }
        syncOnline();
        return;
      }

      if ((kickedRef.current.get(uid) || 0) > tMs) return;

      if (p.t === 'pm') {
        if (seenRef.current.has(key)) return;
        seenRef.current.add(key);
        const to = String(p.to || '').slice(0, 40);
        if (uid !== myId && to !== myId) return;
        const text = String(p.m || '').slice(0, 300);
        const voice = parseVoicePayload(p);
        if (!text.trim() && !voice) return;
        usersMapRef.current.set(uid, {
          id: uid,
          n: uname,
          t: tMs,
          ad: Boolean(p.ad),
        });
        const mine = uid === myId;
        const peerId = mine ? to : uid;
        if (!peerId || peerId === myId) return;
        const peerName = mine ? String(p.tn || '?').slice(0, 16) : uname;

        const entry: ChatEntry = voice
          ? {
              key,
              kind: 'voice',
              id: uid,
              u: uname,
              ad: Boolean(p.ad),
              text: text.trim() || 'Tin nhắn thoại',
              timeMs: tMs,
              mine,
              voiceUrl: voice.a,
              voiceDur: voice.d,
              voiceWave: voice.w,
            }
          : {
              key,
              kind: 'msg',
              id: uid,
              u: uname,
              ad: Boolean(p.ad),
              text,
              timeMs: tMs,
              mine,
            };

        setPmThreads((prev) => {
          const existing = prev[peerId] ?? {
            id: peerId,
            name: peerName,
            entries: [
              {
                key: `pm-sys-${peerId}`,
                kind: 'sys' as const,
                text: `Chat riêng với ${peerName}`,
                timeMs: tMs,
              },
            ],
            unread: 0,
          };
          const shouldUnread =
            !mine && live && (!activeRef.current || activeThreadRef.current !== peerId);
          return {
            ...prev,
            [peerId]: {
              ...existing,
              name: mine ? existing.name : uname,
              unread: shouldUnread ? existing.unread + 1 : existing.unread,
              entries: [...existing.entries, entry].slice(-120),
            },
          };
        });

        if (!mine && live && activeThreadRef.current !== peerId) {
          onToast(
            voice
              ? `🎤 ${uname} gửi tin nhắn thoại`
              : `💬 ${uname}: ${text.slice(0, 28)}`,
          );
        }
        syncOnline();
        return;
      }

      if (p.t === 'voice') {
        if (seenRef.current.has(key)) return;
        seenRef.current.add(key);
        const voice = parseVoicePayload(p);
        if (!voice) return;
        usersMapRef.current.set(uid, {
          id: uid,
          n: uname,
          t: tMs,
          ad: Boolean(p.ad),
        });
        const to = String(p.to || '').slice(0, 40);
        const isPm = Boolean(to);
        if (isPm) {
          if (uid !== myId && to !== myId) return;
          const mine = uid === myId;
          const peerId = mine ? to : uid;
          if (!peerId || peerId === myId) return;
          const peerName = mine ? String(p.tn || '?').slice(0, 16) : uname;
          setPmThreads((prev) => {
            const existing = prev[peerId] ?? {
              id: peerId,
              name: peerName,
              entries: [
                {
                  key: `pm-sys-${peerId}`,
                  kind: 'sys' as const,
                  text: `Chat riêng với ${peerName}`,
                  timeMs: tMs,
                },
              ],
              unread: 0,
            };
            const shouldUnread =
              !mine && live && (!activeRef.current || activeThreadRef.current !== peerId);
            return {
              ...prev,
              [peerId]: {
                ...existing,
                name: mine ? existing.name : uname,
                unread: shouldUnread ? existing.unread + 1 : existing.unread,
                entries: [
                  ...existing.entries,
                  {
                    key,
                    kind: 'voice' as const,
                    id: uid,
                    u: uname,
                    ad: Boolean(p.ad),
                    text: 'Tin nhắn thoại',
                    timeMs: tMs,
                    mine,
                    voiceUrl: voice.a,
                    voiceDur: voice.d,
                    voiceWave: voice.w,
                  },
                ].slice(-120),
              },
            };
          });
          if (!mine && live && activeThreadRef.current !== peerId) {
            onToast(`🎤 ${uname} gửi tin nhắn thoại`);
          }
        } else {
          appendRoom({
            key,
            kind: 'voice',
            id: uid,
            u: uname,
            ad: Boolean(p.ad),
            text: 'Tin nhắn thoại',
            timeMs: tMs,
            mine: uid === myId,
            voiceUrl: voice.a,
            voiceDur: voice.d,
            voiceWave: voice.w,
          });
          if (uid !== myId && live && (!activeRef.current || activeThreadRef.current !== 'room')) {
            setRoomUnread((c) => c + 1);
          }
        }
        syncOnline();
        return;
      }

      if (p.t === 'msg') {
        if (seenRef.current.has(key)) return;
        seenRef.current.add(key);
        const text = String(p.m || '').slice(0, 300);
        const voice = parseVoicePayload(p);
        if (!text.trim() && !voice) return;
        usersMapRef.current.set(uid, {
          id: uid,
          n: uname,
          t: tMs,
          ad: Boolean(p.ad),
        });
        appendRoom(
          voice
            ? {
                key,
                kind: 'voice',
                id: uid,
                u: uname,
                ad: Boolean(p.ad),
                text: text.trim() || 'Tin nhắn thoại',
                timeMs: tMs,
                mine: uid === myId,
                voiceUrl: voice.a,
                voiceDur: voice.d,
                voiceWave: voice.w,
              }
            : {
                key,
                kind: 'msg',
                id: uid,
                u: uname,
                ad: Boolean(p.ad),
                text,
                timeMs: tMs,
                mine: uid === myId,
              },
        );
        if (uid !== myId && live && (!activeRef.current || activeThreadRef.current !== 'room')) {
          setRoomUnread((c) => c + 1);
        }
      } else if (p.t === 'presence' || p.t === 'join') {
        const prevUser = usersMapRef.current.get(uid);
        const isNew = !prevUser || prevUser.t < Date.now() - 100000;
        usersMapRef.current.set(uid, {
          id: uid,
          n: uname,
          t: tMs,
          ad: Boolean(p.ad),
        });
        if (p.t === 'join' && live && uid !== myId && isNew) {
          appendRoom({
            key: `join-${uid}-${tMs}`,
            kind: 'sys',
            text: `${uname} vào phòng`,
            timeMs: tMs,
          });
        }
      } else if (p.t === 'leave') {
        usersMapRef.current.delete(uid);
        if (live && uid !== myId) {
          appendRoom({
            key: `leave-${uid}-${tMs}`,
            kind: 'sys',
            text: `${uname} đã rời phòng`,
            timeMs: tMs,
          });
        }
      }

      syncOnline();
    },
    [appendRoom, disconnect, onToast, syncOnline],
  );

  // Connect/disconnect when chat tab becomes active
  useEffect(() => {
    if (!active) {
      if (esRef.current) {
        chatSend({ t: 'leave' }).catch(() => {});
        disconnect();
      }
      return;
    }

    const left = banUntil() - Date.now();
    if (left > 0) {
      onToast(`Bạn bị tạm cấm chat ${Math.ceil(left / 60000)} phút`);
      setStatus('err');
      return;
    }

    setRoomUnread(0);
    setRoomEntries((prev) =>
      prev.length
        ? prev
        : [
            {
              key: 'welcome',
              kind: 'sys',
              text: 'Chào mừng đến phòng chat chung 1chai65.',
              timeMs: Date.now(),
            },
          ],
    );

    const myId = myIdRef.current;
    usersMapRef.current.set(myId, {
      id: myId,
      n: myNickRef.current,
      t: Date.now(),
      ad: Boolean(adminTokenRef.current),
    });
    syncOnline();

    openedAtRef.current = Date.now();
    setStatus('connecting');
    const since = openedAtRef.current - CHAT_WINDOW_MS;
    const es = new EventSource(`${CHAT_URL}.json?orderBy=%22ts%22&startAt=${since}`);
    esRef.current = es;

    es.onopen = () => setStatus('on');
    es.onerror = () => setStatus('err');

    const onFirebase = (e: MessageEvent) => {
      let ev: { path?: string; data?: Record<string, unknown> | null };
      try {
        ev = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!ev || typeof ev.path !== 'string') return;
      const items: [string, RawChatPayload][] = [];
      if (ev.path === '/') {
        if (ev.data && typeof ev.data === 'object') {
          Object.keys(ev.data).forEach((k) => {
            const v = ev.data![k];
            if (v && typeof v === 'object') items.push([k, v as RawChatPayload]);
          });
        }
      } else {
        const parts = ev.path.split('/').filter(Boolean);
        if (parts.length === 1 && ev.data && typeof ev.data === 'object') {
          items.push([parts[0], ev.data as RawChatPayload]);
        }
      }
      items
        .filter(([, m]) => m && typeof m.ts === 'number')
        .sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0))
        .forEach(([key, m]) => handlePayload(key, m, m.ts!));
    };

    es.addEventListener('put', onFirebase as EventListener);
    es.addEventListener('patch', onFirebase as EventListener);
    es.addEventListener('cancel', () => setStatus('err'));

    chatSend({ t: 'join' }).catch(() => setStatus('err'));
    beatRef.current = setInterval(() => {
      chatSend({ t: 'presence' }).catch(() => {});
      syncOnline();
    }, 40000);

    const onPageHide = () => {
      fetch(`${CHAT_URL}/s_${myId}.json`, {
        method: 'PUT',
        keepalive: true,
        body: JSON.stringify({
          t: 'leave',
          id: myId,
          u: myNickRef.current,
          ts: { '.sv': 'timestamp' },
        }),
      }).catch(() => {});
    };
    window.addEventListener('pagehide', onPageHide);

    const tick = setInterval(syncOnline, 15000);

    return () => {
      window.removeEventListener('pagehide', onPageHide);
      clearInterval(tick);
      if (esRef.current) {
        chatSend({ t: 'leave' }).catch(() => {});
      }
      disconnect();
    };
  }, [active, chatSend, disconnect, handlePayload, onToast, syncOnline]);

  const kickUser = useCallback(
    (id: string, name: string) => {
      if (!adminTokenRef.current) return;
      chatSend({ t: 'kick', tid: id, tn: name, k: adminTokenRef.current }).catch(() =>
        onToast('Không gửi được lệnh đuổi'),
      );
    },
    [chatSend, onToast],
  );

  const sendMessage = useCallback(
    (rawText: string): boolean => {
      const text = rawText.trim();
      if (!text) return false;

      if (text.startsWith('/')) {
        const parts = text.split(/\s+/);
        const cmd = parts[0].toLowerCase();
        const arg = parts.slice(1).join(' ');
        if (cmd === '/admin') {
          const tk = sha256(`chai65-admin|${arg}`);
          if (sha256(tk) === ADMIN_CHECK) {
            setAdminToken(tk);
            adminTokenRef.current = tk;
            lsSet('chai65-admin-token', tk);
            appendSystemHere('Bạn đã bật quyền Admin. Gõ /unadmin để thoát.');
            chatSend({ t: 'presence' }).catch(() => {});
            syncOnline();
          } else {
            appendSystemHere('Sai mật khẩu admin.');
          }
          return true;
        }
        if (cmd === '/unadmin') {
          setAdminToken('');
          adminTokenRef.current = '';
          lsSet('chai65-admin-token', '');
          appendSystemHere('Đã thoát quyền admin.');
          chatSend({ t: 'presence' }).catch(() => {});
          syncOnline();
          return true;
        }
        if (cmd === '/kick') {
          if (!adminTokenRef.current) {
            appendSystemHere('Bạn không có quyền admin.');
            return true;
          }
          const q = arg.toLowerCase();
          const others = getOnlineList().filter((u) => u.id !== myIdRef.current);
          const target =
            others.find((u) => u.n.toLowerCase() === q) ||
            others.find((u) => q && u.n.toLowerCase().startsWith(q));
          if (target) kickUser(target.id, target.n);
          else appendSystemHere(`Không tìm thấy: ${arg}`);
          return true;
        }
      }

      if (banUntil() > Date.now()) {
        onToast('Bạn đang bị cấm chat');
        return false;
      }

      const now = Date.now();
      if (now - lastSendRef.current < 900) {
        onToast('Gửi chậm một chút nhé!');
        return false;
      }
      lastSendRef.current = now;

      const thread = activeThreadRef.current;
      const promise =
        thread === 'room'
          ? chatSend({ t: 'msg', m: text.slice(0, 300) })
          : chatSend({
              t: 'pm',
              to: thread,
              tn: pmThreads[thread]?.name ?? '?',
              m: text.slice(0, 300),
            });

      promise.catch((err: Error) => {
        setStatus('err');
        const msg = err?.message ?? '';
        onToast(
          /Failed to fetch|NetworkError|Load failed/i.test(msg) || !msg
            ? 'Không kết nối được Firebase'
            : msg,
        );
      });
      return true;
    },
    [appendSystemHere, chatSend, getOnlineList, kickUser, onToast, pmThreads, syncOnline],
  );

  const sendVoiceMessage = useCallback(
    (dataUrl: string, durationSec: number, wave: string): boolean => {
      if (!VOICE_DATA_RE.test(dataUrl.slice(0, 100))) {
        onToast('Định dạng âm thanh không hợp lệ');
        return false;
      }
      if (dataUrl.length > VOICE_MAX_CHARS) {
        onToast('Tin nhắn thoại quá lớn');
        return false;
      }
      if (banUntil() > Date.now()) {
        onToast('Bạn đang bị cấm chat');
        return false;
      }
      const now = Date.now();
      if (now - lastSendRef.current < 1000) {
        onToast('Gửi chậm một chút nhé!');
        return false;
      }
      lastSendRef.current = now;

      const d = Math.round(Math.min(120, Math.max(0, durationSec)) * 10) / 10;
      const w = String(wave || '')
        .replace(/[^1-9]/g, '')
        .slice(0, VOICE_BARS);
      const thread = activeThreadRef.current;
      const promise =
        thread === 'room'
          ? chatSend({ t: 'msg', m: '', a: dataUrl, d, w })
          : chatSend({
              t: 'pm',
              to: thread,
              tn: pmThreads[thread]?.name ?? '?',
              m: '',
              a: dataUrl,
              d,
              w,
            });

      promise.catch((err: Error) => {
        setStatus('err');
        const msg = err?.message ?? '';
        onToast(
          /Failed to fetch|NetworkError|Load failed/i.test(msg) || !msg
            ? 'Không gửi được tin nhắn thoại'
            : msg,
        );
      });
      return true;
    },
    [chatSend, onToast, pmThreads],
  );

  const changeNick = useCallback(
    (raw: string): boolean => {
      const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!cleaned) return false;
      const taken = getOnlineList().some(
        (u) => u.id !== myIdRef.current && u.n.toLowerCase() === cleaned.toLowerCase(),
      );
      if (taken) {
        onToast(`Tên "${cleaned}" đã có người dùng`);
        return false;
      }
      setMyNick(cleaned);
      myNickRef.current = cleaned;
      lsSet('chai65-chat-nick', cleaned);
      usersMapRef.current.set(myIdRef.current, {
        id: myIdRef.current,
        n: cleaned,
        t: Date.now(),
        ad: Boolean(adminTokenRef.current),
      });
      if (activeRef.current) {
        chatSend({ t: 'presence' }).catch(() => {});
      }
      syncOnline();
      onToast(`Đã đổi tên: ${cleaned}`);
      return true;
    },
    [chatSend, getOnlineList, onToast, syncOnline],
  );

  const openPM = useCallback((id: string, name: string) => {
    setPmThreads((prev) => {
      const existing = prev[id] ?? {
        id,
        name,
        entries: [
          {
            key: `pm-sys-${id}`,
            kind: 'sys' as const,
            text: `Chat riêng với ${name}`,
            timeMs: Date.now(),
          },
        ],
        unread: 0,
      };
      return {
        ...prev,
        [id]: { ...existing, unread: 0 },
      };
    });
    setActiveThread(id);
  }, []);

  const closePM = useCallback((id: string) => {
    setPmThreads((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setActiveThread((curr) => (curr === id ? 'room' : curr));
  }, []);

  const selectThread = useCallback((id: string) => {
    setActiveThread(id);
    if (id === 'room') {
      setRoomUnread(0);
    } else {
      setPmThreads((prev) => {
        const t = prev[id];
        if (!t) return prev;
        return { ...prev, [id]: { ...t, unread: 0 } };
      });
    }
  }, []);

  const totalUnread =
    roomUnread +
    Object.values(pmThreads).reduce((sum, thread) => sum + thread.unread, 0);

  return {
    myId: myIdRef.current,
    myNick,
    isAdmin: Boolean(adminToken),
    status,
    roomEntries,
    pmThreads,
    activeThread,
    onlineUsers,
    totalUnread,
    roomUnread,
    sendMessage,
    sendVoiceMessage,
    changeNick,
    openPM,
    closePM,
    selectThread,
    kickUser,
  };
}
