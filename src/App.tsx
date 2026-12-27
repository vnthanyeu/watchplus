import { useCallback, useEffect, useRef, useState } from 'react';
import { DesktopStudioFrame } from './components/DesktopStudioFrame';
import { WatchChatView } from './components/WatchChatView';
import { WatchMenuView } from './components/WatchMenuView';
import { WatchPlayerView } from './components/WatchPlayerView';
import { WatchPlaylistView } from './components/WatchPlaylistView';
import { WatchShell } from './components/WatchShell';
import { useChat } from './hooks/useChat';
import { useMusicPlayer } from './hooks/useMusicPlayer';
import { WatchShape, WatchTab } from './types/music';
import { SOUNDCLOUD_EMBED_URL, WATCH_PRESETS } from './utils/musicUtils';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener: (ev: string, cb: () => void) => void;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WatchTab>('player');
  const [presetId, setPresetId] = useState<WatchShape>('rect-25');
  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));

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
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const player = useMusicPlayer({ onToast: showToast });
  const chat = useChat({ active: activeTab === 'chat', onToast: showToast });

  const playerStateRef = useRef({
    isPlaying: player.isPlaying,
    pauseSong: player.pauseSong,
    playSong: player.playSong,
  });
  playerStateRef.current = {
    isPlaying: player.isPlaying,
    pauseSong: player.pauseSong,
    playSong: player.playSong,
  };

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
  const preset = WATCH_PRESETS.find((p) => p.id === presetId) ?? WATCH_PRESETS[1];

  const effectiveRound =
    !isNativeWatchViewport && !isFullscreenPreview && preset.round;

  const watchScreen = (
    <WatchShell
      activeTab={activeTab}
      onChangeTab={setActiveTab}
      offlineMode={player.offlineMode}
      chatUnread={activeTab === 'chat' ? 0 : chat.totalUnread}
      round={effectiveRound}
      toast={toast}
    >
      {activeTab === 'player' && (
        <WatchPlayerView
          currentSong={player.currentSong}
          isPlaying={player.isPlaying}
          isShuffle={player.isShuffle}
          repeatMode={player.repeatMode}
          waveTheme={player.waveTheme}
          progressRatio={player.progressRatio}
          currentTimeText={player.currentTimeText}
          totalTimeText={player.totalTimeText}
          scStatus={player.scStatus}
          offlineMode={player.offlineMode}
          analyserRef={player.analyserRef}
          dataArrayRef={player.dataArrayRef}
          onTogglePlay={player.togglePlay}
          onPrev={player.prevSong}
          onNext={player.nextSong}
          onSeek={player.seekToRatio}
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
          onSelectSong={(idx) => {
            player.loadSong(idx, true);
            setActiveTab('player');
          }}
          onSelectSearchResult={(source, idx) => {
            player.playFromSource(source, idx);
            setActiveTab('player');
          }}
          onSwitchOnline={player.switchToOnline}
          onSwitchOffline={() => {
            player.switchToOfflineSaved();
          }}
          onPickOfflineFiles={handlePickOfflineFiles}
          onClearOffline={player.clearOfflineTracks}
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
          onSend={chat.sendMessage}
          onSendVoice={chat.sendVoiceMessage}
          onChangeNick={chat.changeNick}
          onOpenPM={chat.openPM}
          onClosePM={chat.closePM}
          onSelectThread={chat.selectThread}
          onKickUser={chat.kickUser}
          onHoldMusic={holdMusic}
          onReleaseMusic={releaseMusic}
          onToast={showToast}
        />
      )}

      {activeTab === 'menu' && (
        <WatchMenuView
          waveTheme={player.waveTheme}
          isShuffle={player.isShuffle}
          repeatMode={player.repeatMode}
          offlineMode={player.offlineMode}
          savedCount={player.savedTracks.length}
          wakeLockEnabled={wakeLockEnabled}
          wakeLockSupported={wakeLockSupported}
          onChangeTheme={player.setWaveTheme}
          onToggleShuffle={player.toggleShuffle}
          onCycleRepeat={player.cycleRepeat}
          onSwitchOnline={player.switchToOnline}
          onSwitchOffline={() => {
            player.switchToOfflineSaved();
          }}
          onPickOfflineFiles={handlePickOfflineFiles}
          onToggleWakeLock={toggleWakeLock}
        />
      )}
    </WatchShell>
  );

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
          waveTheme={player.waveTheme}
          isFullscreenPreview={isFullscreenPreview}
          onSelectPreset={setPresetId}
          onChangeWaveTheme={player.setWaveTheme}
          onToggleFullscreen={() => setIsFullscreenPreview((v) => !v)}
          onCrownPress={() => setActiveTab('player')}
        >
          {watchScreen}
        </DesktopStudioFrame>
      )}
    </>
  );
}
