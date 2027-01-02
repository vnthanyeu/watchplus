export type WaveTheme = 'pink' | 'cyan' | 'rainbow' | 'white';

export type BgEffect = 'off' | 'rain' | 'fireflies' | 'aurora' | 'butterflies';

export type AccentColor = 'pink' | 'cyan' | 'amber' | 'purple';

export type EqPreset = 'flat' | 'bass' | 'vocal' | 'chill';

export type PlaybackSpeed = 0.75 | 1 | 1.25;

export type SleepTimerMinutes = 0 | 15 | 30 | 60;

/** 0 = Off, 1 = Repeat All, 2 = Repeat One */
export type RepeatMode = 0 | 1 | 2;

export type WatchTab = 'player' | 'playlist' | 'chat' | 'menu';

export type WatchShape = 'micro-18' | 'rect-25' | 'round-25' | 'large-35';

export type DisplayShapeMode = 'auto' | 'rect' | 'round';

export interface WatchPreset {
  id: WatchShape;
  label: string;
  spec: string;
  width: number;
  height: number;
  radius: number;
  round: boolean;
}

export interface Song {
  id: string;
  title: string;
  fullTitle: string;
  artist: string;
  duration: string;
  durationMs: number;
  isSC: boolean;
  scIndex?: number;
  src?: string;
  artworkUrl?: string;
  isLoadedMeta: boolean;
}

export interface SavedTrack {
  id?: number | string;
  name: string;
  blob: Blob;
}

export interface ChatUser {
  id: string;
  n: string;
  t: number;
  ad: boolean;
}

export interface ChatEntry {
  key: string;
  kind: 'msg' | 'sys' | 'voice';
  id?: string;
  u?: string;
  ad?: boolean;
  text: string;
  timeMs: number;
  mine?: boolean;
  voiceUrl?: string;
  voiceDur?: number;
  voiceWave?: string;
}

export interface PmThread {
  id: string;
  name: string;
  entries: ChatEntry[];
  unread: number;
}

export type ChatConnectionStatus = 'idle' | 'connecting' | 'on' | 'err';

export interface SCWidgetSound {
  title?: string;
  duration?: number;
  artwork_url?: string;
  user?: {
    username?: string;
    avatar_url?: string;
  };
}

export interface SCWidgetProgress {
  relativePosition?: number;
  currentPosition?: number;
}

export interface SCWidgetInstance {
  bind: (event: string, cb: (data?: unknown) => void) => void;
  unbind: (event: string) => void;
  getSounds: (cb: (sounds: SCWidgetSound[]) => void) => void;
  getCurrentSound: (cb: (sound: SCWidgetSound | null) => void) => void;
  getDuration: (cb: (duration: number) => void) => void;
  seekTo: (ms: number) => void;
  skip: (index: number) => void;
  setVolume?: (volume: number) => void;
  play: () => void;
  pause: () => void;
}

declare global {
  interface Window {
    SC?: {
      Widget: {
        (iframe: HTMLIFrameElement): SCWidgetInstance;
        Events: {
          READY: string;
          PLAY: string;
          PAUSE: string;
          FINISH: string;
          PLAY_PROGRESS: string;
        };
      };
    };
  }
}
