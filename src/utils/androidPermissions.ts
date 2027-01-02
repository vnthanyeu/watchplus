export interface NativeMediaState {
  title: string;
  artist: string;
  album: string;
  artworkUrl?: string;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
}

interface WatchAndroidBridge {
  isNativeAndroid?: () => boolean;
  requestPermissions?: () => void;
  requestAudioPermission?: () => void;
  openBluetoothSettings?: () => void;
  syncMediaState?: (json: string) => void;
  stopMediaService?: () => void;
}

declare global {
  interface Window {
    WatchAndroid?: WatchAndroidBridge;
  }
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    Boolean(window.WatchAndroid?.isNativeAndroid?.()) ||
    /android/i.test(navigator.userAgent)
  );
}

export function hasNativeAndroidBridge(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.WatchAndroid?.requestPermissions);
}

/**
 * Automatically requests Bluetooth & Audio/Storage permissions on Android APK
 * via the native WatchAndroid bridge (injected by MainActivity.java in CI),
 * or safely checks browser permissions on Android web browsers without throwing.
 */
export function requestAndroidPermissions(): 'native' | 'web' | 'none' {
  if (typeof window === 'undefined') return 'none';

  if (window.WatchAndroid?.requestPermissions) {
    try {
      window.WatchAndroid.requestPermissions();
      return 'native';
    } catch {
      return 'none';
    }
  }

  if (isAndroidDevice() && navigator.permissions?.query) {
    try {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .catch(() => {});
      navigator.permissions
        .query({ name: 'bluetooth' as PermissionName })
        .catch(() => {});
      return 'web';
    } catch {
      return 'none';
    }
  }

  return 'none';
}

export function openNativeBluetoothSettings(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.WatchAndroid?.openBluetoothSettings) {
    try {
      window.WatchAndroid.openBluetoothSettings();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function requestNativeAudioPermission(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.WatchAndroid?.requestAudioPermission) {
    try {
      window.WatchAndroid.requestAudioPermission();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function syncNativeMediaState(state: NativeMediaState): boolean {
  if (typeof window === 'undefined') return false;
  if (window.WatchAndroid?.syncMediaState) {
    try {
      window.WatchAndroid.syncMediaState(JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function stopNativeMediaService(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.WatchAndroid?.stopMediaService) {
    try {
      window.WatchAndroid.stopMediaService();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
