import { useCallback, useEffect, useRef, useState } from 'react';
import { DesktopStudioFrame } from './components/DesktopStudioFrame';
import { PhoneQrSender } from './components/PhoneQrSender';
import { WatchChatView, encodeSongCard } from './components/WatchChatView';
import { WatchMenuView } from './components/WatchMenuView';
import { WatchPlayerView } from './components/WatchPlayerView';
import { WatchPlaylistView } from './components/WatchPlaylistView';
import { WatchShell } from './components/WatchShell';
import { useChat } from './hooks/useChat';
import { RoomSyncPayload, useListenTogether } from './hooks/useListenTogether';
import { useMusicPlayer } from './hooks/useMusicPlayer';
import { useQrPeerSync } from './hooks/useQrPeerSync';
import { AccentColor, BgEffect, DisplayShapeMode, WatchTab } from './types/music';
import { requestAndroidPermissions } from './utils/androidPermissions';
import { SOUNDCLOUD_EMBED_URL, WATCH_PRESETS } from './utils/musicUtils';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener: (ev: string, cb: () => void) => void;
}

export default function App() {
  const [sendToPeerId, setSendToPeerId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('sendTo')?.trim();
    return raw ? raw : null;
  });
  const [qrSyncEnabled, setQrSyncEnabled] = useState(false);
  const [activeTab, setActiveTab] = useState<WatchTab>('player');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));
  const [shapeMode, setShapeMode] = useState<DisplayShapeMode>(() => {
    if (typeof window === 'undefined') return 'auto';
    const saved = window.localStorage.getItem('chai65-watch-shape');
    return saved === 'round' || saved === 'rect' || saved === 'auto' ? saved : 'auto';
  });
  const [mediaIsRound, setMediaIsRound] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    try {
      return window.matchMedia('(shape: round)').matches;
    } catch {
      return false;
    }
  });

  // Wake Lock API for keeping the 2.5-inch watch screen awake while listening
  const [wakeLockSupported] = useState(
    () => typeof navigator !== 'undefined' && 'wakeLock' in navigator,
  );
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const wakeSentinelRef = useRef<WakeLockSentinelLike | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    let mq: MediaQueryList | null = null;
    const onMq = (e: MediaQueryListEvent) => setMediaIsRound(e.matches);
    try {
      if (window.matchMedia) {
        mq = window.matchMedia('(shape: round)');
        if (mq.addEventListener) mq.addEventListener('change', onMq);
      }
    } catch {
      // ignore unsupported media query
    }
    return () => {
      window.removeEventListener('resize', onResize);
      if (mq && mq.removeEventListener) mq.removeEventListener('change', onMq);
    };
  }, []);

  const handleChangeShapeMode = useCallback(
    (mode: DisplayShapeMode) => {
      setShapeMode(mode);
      try {
        window.localStorage.setItem('chai65-watch-shape', mode);
      } catch {
        // ignore storage quota errors
      }
      showToast(
        mode === 'round'
          ? 'Đã bật giao diện Mặt tròn'
          : mode === 'rect'
            ? 'Đã chuyển sang Mặt vuông'
            : 'Tự động nhận diện mặt đồng hồ',
      );
    },
    [showToast],
  );

  // Request Bluetooth & Audio/Storage permissions automatically on Android APK launch
  useEffect(() => {
    requestAndroidPermissions();
  }, []);

  const player = useMusicPlayer({ onToast: showToast });
  const chat = useChat({ active: !sendToPeerId && activeTab === 'chat', onToast: showToast });

  const handleReceiveQrFiles = useCallback(
    (files: File[]) => {
      if (!files.length) return;
      player.addOfflineFiles(files);
      setActiveTab('player');
    },
    [player],
  );

  const handleReceiveQrLink = useCallback(
    (url: string, title?: string) => {
      player.addExternalLinkTrack(url, title);
      setActiveTab('player');
    },
    [player],
  );

  const qrSync = useQrPeerSync({
    active: !sendToPeerId && qrSyncEnabled,
    onReceiveFiles: handleReceiveQrFiles,
    onReceiveLink: handleReceiveQrLink,
    onToast: showToast,
  });

  const playerStateRef = useRef({
    isPlaying: player.isPlaying,
    currentIndex: player.currentIndex,
    progressRatio: player.progressRatio,
    songsLength: player.songs.length,
    bgEffect: player.bgEffect,
    accentColor: player.accentColor,
    pauseSong: player.pauseSong,
    playSong: player.playSong,
    loadSong: player.loadSong,
    seekToRatio: player.seekToRatio,
    setBgEffect: player.setBgEffect,
    setAccentColor: player.setAccentColor,
  });
  playerStateRef.current = {
    isPlaying: player.isPlaying,
    currentIndex: player.currentIndex,
    progressRatio: player.progressRatio,
    songsLength: player.songs.length,
    bgEffect: player.bgEffect,
    accentColor: player.accentColor,
    pauseSong: player.pauseSong,
    playSong: player.playSong,
    loadSong: player.loadSong,
    seekToRatio: player.seekToRatio,
    setBgEffect: player.setBgEffect,
    setAccentColor: player.setAccentColor,
  };

  const getSyncState = useCallback((): RoomSyncPayload => {
    const s = playerStateRef.current;
    return {
      isPlaying: s.isPlaying,
      songIndex: s.currentIndex,
      progressRatio: s.progressRatio,
      bgEffect: s.bgEffect,
      accentColor: s.accentColor,
    };
  }, []);

  const handleRemoteSync = useCallback((payload: RoomSyncPayload) => {
    const s = playerStateRef.current;
    if (payload.bgEffect !== undefined && payload.bgEffect !== s.bgEffect) {
      s.setBgEffect(payload.bgEffect);
    }
    if (payload.accentColor !== undefined && payload.accentColor !== s.accentColor) {
      s.setAccentColor(payload.accentColor);
    }
    const trackChanged =
      typeof payload.songIndex === 'number' &&
      payload.songIndex >= 0 &&
      payload.songIndex < s.songsLength &&
      payload.songIndex !== s.currentIndex;

    if (trackChanged && payload.songIndex !== undefined) {
      const targetPlay =
        typeof payload.isPlaying === 'boolean' ? payload.isPlaying : s.isPlaying;
      s.loadSong(payload.songIndex, targetPlay);
      if (typeof payload.progressRatio === 'number' && payload.progressRatio > 0.01) {
        setTimeout(() => {
          playerStateRef.current.seekToRatio(payload.progressRatio!);
        }, 250);
      }
      return;
    }

    if (typeof payload.isPlaying === 'boolean' && payload.isPlaying !== s.isPlaying) {
      if (payload.isPlaying) s.playSong();
      else s.pauseSong();
    }

    if (typeof payload.progressRatio === 'number') {
      const delta = Math.abs(payload.progressRatio - s.progressRatio);
      if (delta > 0.015) {
        s.seekToRatio(payload.progressRatio);
      }
    }
  }, []);

  const listen = useListenTogether({
    getCurrentState: getSyncState,
    onRemoteSync: handleRemoteSync,
    onToast: showToast,
  });

  const handleSyncedTogglePlay = useCallback(() => {
    const nextPlaying = !player.isPlaying;
    player.togglePlay();
    listen.emitSync({ isPlaying: nextPlaying });
  }, [listen, player]);

  const handleSyncedSelectSong = useCallback(
    (idx: number) => {
      player.loadSong(idx, true);
      listen.emitSync({ songIndex: idx, isPlaying: true, progressRatio: 0 });
      setActiveTab('player');
    },
    [listen, player],
  );

  const pickShuffleIndex = useCallback(() => {
    const len = player.songs.length;
    if (len <= 1) return player.currentIndex;
    let next = player.currentIndex;
    while (next === player.currentIndex) {
      next = Math.floor(Math.random() * len);
    }
    return next;
  }, [player.currentIndex, player.songs.length]);

  const handleSyncedPrev = useCallback(() => {
    const len = player.songs.length;
    if (!len) return;
    const prevIdx = player.isShuffle
      ? pickShuffleIndex()
      : (player.currentIndex - 1 + len) % len;
    player.loadSong(prevIdx, true);
    listen.emitSync({ songIndex: prevIdx, isPlaying: true, progressRatio: 0 });
  }, [listen, pickShuffleIndex, player]);

  const handleSyncedNext = useCallback(() => {
    const len = player.songs.length;
    if (!len) return;
    const nextIdx = player.isShuffle
      ? pickShuffleIndex()
      : (player.currentIndex + 1) % len;
    player.loadSong(nextIdx, true);
    listen.emitSync({ songIndex: nextIdx, isPlaying: true, progressRatio: 0 });
  }, [listen, pickShuffleIndex, player]);

  const handleSyncedSeek = useCallback(
    (ratio: number) => {
      const clamped = Math.max(0, Math.min(1, ratio));
      player.seekToRatio(clamped);
      listen.emitSync({ progressRatio: clamped });
    },
    [listen, player],
  );

  const handleSyncedBgEffect = useCallback(
    (effect: BgEffect) => {
      player.setBgEffect(effect);
      listen.emitSync({ bgEffect: effect });
    },
    [listen, player],
  );

  const handleSyncedAccent = useCallback(
    (color: AccentColor) => {
      player.setAccentColor(color);
      listen.emitSync({ accentColor: color });
    },
    [listen, player],
  );

  const handleInviteListen = useCallback(() => {
    const code = listen.activeRoomId ?? listen.myRoomCode;
    listen.startHostRoom();
    const songTitle = player.currentSong?.title || '1chai65 Mix';
    const cardMsg = encodeSongCard(songTitle, player.currentIndex, code);
    const sent = chat.sendMessage(cardMsg);
    if (sent) {
      showToast(`Đã gửi lời mời nghe · ID ${code}`);
    }
  }, [chat, listen, player.currentIndex, player.currentSong?.title, showToast]);

  const handleJoinSharedRoom = useCallback(
    (roomCode: string, songIndex?: number) => {
      if (roomCode && /^\d{4}$/.test(roomCode)) {
        listen.joinRoom(roomCode);
      }
      if (
        typeof songIndex === 'number' &&
        songIndex >= 0 &&
        songIndex < player.songs.length
      ) {
        player.loadSong(songIndex, true);
      }
      setActiveTab('player');
    },
    [listen, player],
  );

  const holdMusic = useCallback(() => {
    if (playerStateRef.current.isPlaying) {
      playerStateRef.current.pauseSong();
      return true;
    }
    return false;
  }, []);

  const releaseMusic = useCallback((held: boolean) => {
    if (held && !playerStateRef.current.isPlaying) {
      playerStateRef.current.playSong();
    }
  }, []);

  const toggleWakeLock = useCallback(async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) return;

    if (wakeLockEnabled) {
      try {
        await wakeSentinelRef.current?.release();
      } catch {
        // ignore
      }
      wakeSentinelRef.current = null;
      setWakeLockEnabled(false);
      showToast('Đã tắt giữ sáng màn hình');
      return;
    }

    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeSentinelRef.current = sentinel;
      setWakeLockEnabled(true);
      sentinel.addEventListener('release', () => {
        wakeSentinelRef.current = null;
        setWakeLockEnabled(false);
      });
      showToast('Đang giữ sáng màn hình');
    } catch {
      showToast('Không thể bật giữ sáng');
    }
  }, [showToast, wakeLockEnabled]);

  useEffect(() => {
    return () => {
      wakeSentinelRef.current?.release().catch(() => {});
    };
  }, []);

  const handlePickOfflineFiles = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      player.addOfflineFiles(files);
      setActiveTab('player');
    }
    e.target.value = '';
  };

  // Detect real small watch / mini wrist phone viewport (1.8" to 3.5") vs desktop showcase
  const isNativeWatchViewport =
    viewport.w <= 600 || (viewport.w <= 680 && viewport.h <= 640);
  const aspectRatio = viewport.w / Math.max(1, viewport.h);
  const autoDetectedRound =
    isNativeWatchViewport && (mediaIsRound || (aspectRatio >= 0.94 && aspectRatio <= 1.06));
  const effectiveRound =
    shapeMode === 'round' ? true : shapeMode === 'rect' ? false : autoDetectedRound;
  const preset = effectiveRound ? WATCH_PRESETS[2] : WATCH_PRESETS[1];

  const watchScreen = (
    <WatchShell
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      offlineMode={player.offlineMode}
      chatUnread={activeTab === 'chat' ? 0 : chat.totalUnread}
      round={effectiveRound}
      toast={toast}
      accentColor={player.accentColor}
      listenTogetherActive={listen.isRoomActive}
      listenTogetherRoomId={listen.activeRoomId}
      onLeaveListenTogether={listen.leaveRoom}
      sleepTimerActive={player.sleepRemainingSec > 0}
      volume={player.volume}
      onChangeVolume={player.setVolume}
    >
      {activeTab === 'player' && (
        <WatchPlayerView
          currentSong={player.currentSong}
          isPlaying={player.isPlaying}
          isShuffle={player.isShuffle}
          repeatMode={player.repeatMode}
          waveTheme={player.waveTheme}
          bgEffect={player.bgEffect}
          accentColor={player.accentColor}
          progressRatio={player.progressRatio}
          currentTimeMs={player.currentTimeMs}
          currentTimeText={player.currentTimeText}
          totalTimeText={player.totalTimeText}
          scStatus={player.scStatus}
          offlineMode={player.offlineMode}
          analyserRef={player.analyserRef}
          dataArrayRef={player.dataArrayRef}
          onTogglePlay={handleSyncedTogglePlay}
          onPrev={handleSyncedPrev}
          onNext={handleSyncedNext}
          onSeek={handleSyncedSeek}
          onToggleShuffle={player.toggleShuffle}
          onCycleRepeat={player.cycleRepeat}
        />
      )}

      {activeTab === 'playlist' && (
        <WatchPlaylistView
          songs={player.songs}
          onlineSongs={player.onlineLibrary}
          currentIndex={player.currentIndex}
          isPlaying={player.isPlaying}
          offlineMode={player.offlineMode}
          savedTracks={player.savedTracks}
          scStatus={player.scStatus}
          accentColor={player.accentColor}
          favoriteIds={player.favoriteIds}
          onSelectSong={handleSyncedSelectSong}
          onSelectSearchResult={(source, idx) => {
            player.playFromSource(source, idx);
            if (source === 'online') {
              listen.emitSync({ songIndex: idx, isPlaying: true, progressRatio: 0 });
            }
            setActiveTab('player');
          }}
          onSwitchOnline={player.switchToOnline}
          onSwitchOffline={() => {
            player.switchToOfflineSaved();
          }}
          onPickOfflineFiles={handlePickOfflineFiles}
          onClearOffline={player.clearOfflineTracks}
          onToggleFavorite={player.toggleFavorite}
          onDeleteSong={player.removeSongAt}
        />
      )}

      {activeTab === 'chat' && (
        <WatchChatView
          myId={chat.myId}
          myNick={chat.myNick}
          isAdmin={chat.isAdmin}
          status={chat.status}
          roomEntries={chat.roomEntries}
          pmThreads={chat.pmThreads}
          activeThread={chat.activeThread}
          onlineUsers={chat.onlineUsers}
          roomUnread={chat.roomUnread}
          accentColor={player.accentColor}
          onSend={chat.sendMessage}
          onSendVoice={chat.sendVoiceMessage}
          onChangeNick={chat.changeNick}
          onOpenPM={chat.openPM}
          onClosePM={chat.closePM}
          onSelectThread={chat.selectThread}
          onKickUser={chat.kickUser}
          onHoldMusic={holdMusic}
          onReleaseMusic={releaseMusic}
          onInviteListen={handleInviteListen}
          onJoinSharedRoom={handleJoinSharedRoom}
          onToast={showToast}
        />
      )}

      {activeTab === 'menu' && (
        <WatchMenuView
          waveTheme={player.waveTheme}
          bgEffect={player.bgEffect}
          accentColor={player.accentColor}
          currentSong={player.currentSong}
          isPlaying={player.isPlaying}
          progressRatio={player.progressRatio}
          isShuffle={player.isShuffle}
          repeatMode={player.repeatMode}
          offlineMode={player.offlineMode}
          volume={player.volume}
          eqPreset={player.eqPreset}
          playbackRate={player.playbackRate}
          sleepTimerMinutes={player.sleepTimerMinutes}
          sleepRemainingSec={player.sleepRemainingSec}
          wakeLockEnabled={wakeLockEnabled}
          wakeLockSupported={wakeLockSupported}
          myRoomCode={listen.myRoomCode}
          activeRoomId={listen.activeRoomId}
          isRoomActive={listen.isRoomActive}
          isHost={listen.isHost}
          isPeerConnected={listen.isPeerConnected}
          qrPeerId={qrSync.peerId}
          qrShareUrl={qrSync.shareUrl}
          qrStatus={qrSync.status}
          qrErrorMsg={qrSync.errorMsg}
          qrLastReceived={qrSync.lastReceived}
          onChangeTheme={player.setWaveTheme}
          onChangeBgEffect={handleSyncedBgEffect}
          onChangeAccent={handleSyncedAccent}
          onToggleShuffle={player.toggleShuffle}
          onCycleRepeat={player.cycleRepeat}
          onTogglePlay={handleSyncedTogglePlay}
          onPrev={handleSyncedPrev}
          onNext={handleSyncedNext}
          onToggleWakeLock={toggleWakeLock}
          onChangeVolume={player.setVolume}
          onChangeEq={player.setEqPreset}
          onChangeSpeed={player.setPlaybackRate}
          onSetSleepTimer={player.setSleepTimer}
          onOpenListenRoom={listen.startHostRoom}
          onCopyRoomCode={listen.copyRoomCode}
          onJoinRoom={listen.joinRoom}
          onLeaveRoom={listen.leaveRoom}
          onOpenQrSync={() => setQrSyncEnabled(true)}
          onRegenerateQr={qrSync.regeneratePeer}
          shapeMode={shapeMode}
          onChangeShapeMode={handleChangeShapeMode}
          onToast={showToast}
        />
      )}
    </WatchShell>
  );

  if (sendToPeerId) {
    return (
      <PhoneQrSender
        targetPeerId={sendToPeerId}
        onExitSender={() => {
          setSendToPeerId(null);
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('sendTo');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          } catch {
            // ignore
          }
        }}
      />
    );
  }

  return (
    <>
      {/* Hidden SoundCloud player iframe stays mounted across tab switches */}
      <iframe
        ref={player.scIframeRef}
        id="sc-widget"
        className="sc-hidden-frame"
        title="SoundCloud Audio Engine"
        width="100%"
        height="450"
        scrolling="no"
        frameBorder="0"
        allow="autoplay"
        src={SOUNDCLOUD_EMBED_URL}
      />

      {/* Hidden HTML5 Audio element stays mounted for offline playback */}
      <audio ref={player.audioRef} crossOrigin="anonymous" />

      {/* Hidden file picker for offline music */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      {isNativeWatchViewport ? (
        <div className="w-screen h-[100dvh] bg-black">{watchScreen}</div>
      ) : (
        <DesktopStudioFrame
          preset={preset}
          onCrownPress={() => setActiveTab('player')}
        >
          {watchScreen}
        </DesktopStudioFrame>
      )}
    </>
  );
}
