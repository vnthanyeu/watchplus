import React, { useState } from 'react';
import {
  Bluetooth,
  BluetoothSearching,
  CheckCircle2,
  Settings,
  Smartphone,
  X,
} from 'lucide-react';
import {
  hasNativeAndroidBridge,
  openNativeBluetoothSettings,
  requestAndroidPermissions,
} from '../utils/androidPermissions';

interface BluetoothNavigator extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<{ name?: string; id: string }>;
  };
}

interface PWAInstallButtonProps {
  compact?: boolean;
  height?: number;
  fontSize?: number;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  height = 44,
  fontSize = 12,
}) => {
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<'android' | 'iphone'>('android');
  const [scanning, setScanning] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'ok' | 'info';
    text: string;
  } | null>(null);

  const nativeBridge = hasNativeAndroidBridge();

  const handleOpen = () => {
    requestAndroidPermissions();
    setOpen(true);
  };

  const handleScanBluetooth = async () => {
    setStatusMsg(null);
    requestAndroidPermissions();
    const nav = navigator as BluetoothNavigator;

    if (!nav.bluetooth?.requestDevice) {
      setStatusMsg({
        type: 'info',
        text: 'Trình duyệt này chưa hỗ trợ quét Bluetooth trực tiếp. Hãy mở Cài đặt → Bluetooth trên đồng hồ và điện thoại để ghép đôi.',
      });
      return;
    }

    setScanning(true);
    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
      });
      setStatusMsg({
        type: 'ok',
        text: `Đã chọn thiết bị: ${device.name || 'Thiết bị Bluetooth'}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isCancel =
        err instanceof DOMException && err.name === 'NotFoundError';
      if (isCancel || /cancel|abort/i.test(msg)) {
        setStatusMsg({
          type: 'info',
          text: 'Đã hủy tìm thiết bị Bluetooth.',
        });
      } else {
        setStatusMsg({
          type: 'info',
          text: 'Không thể mở quét Bluetooth. Hãy bật Bluetooth trong Cài đặt của máy.',
        });
      }
    } finally {
      setScanning(false);
    }
  };

  const closeModal = () => {
    setOpen(false);
    setStatusMsg(null);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="w-full rounded-2xl px-3 py-2 bg-sky-500/15 border border-sky-400/50 text-sky-200 font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition hover:bg-sky-500/25 text-center leading-tight"
        style={{ minHeight: height, fontSize }}
      >
        <Bluetooth
          className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0 text-sky-400`}
        />
        <span>Bluetooth</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5"
          data-no-swipe="true"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-[310px] max-h-[88dvh] watch-scroll rounded-2xl glass-surface p-3.5 text-left space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-white font-bold text-[12.5px] leading-snug">
                <Bluetooth className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Bluetooth</span>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Đóng"
                className="w-7 h-7 rounded-lg bg-zinc-800 text-zinc-300 flex items-center justify-center shrink-0 cursor-pointer hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Platform Tabs */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setPlatform('android')}
                className={`h-8 rounded-xl text-[11.5px] font-semibold border flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  platform === 'android'
                    ? 'bg-sky-500 border-sky-400 text-black'
                    : 'bg-zinc-950/80 border-white/10 text-zinc-300'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>Android</span>
              </button>
              <button
                type="button"
                onClick={() => setPlatform('iphone')}
                className={`h-8 rounded-xl text-[11.5px] font-semibold border flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  platform === 'iphone'
                    ? 'bg-sky-500 border-sky-400 text-black'
                    : 'bg-zinc-950/80 border-white/10 text-zinc-300'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>iPhone</span>
              </button>
            </div>

            {/* Pairing Steps */}
            {platform === 'android' ? (
              <ol className="text-[11px] text-zinc-300 leading-relaxed space-y-1 list-decimal list-inside bg-black/35 border border-white/10 rounded-xl p-2.5">
                <li>
                  Trên điện thoại Android, mở{' '}
                  <strong className="text-white">Cài đặt → Bluetooth</strong> và
                  bật.
                </li>
                <li>
                  Trên đồng hồ, bật <strong className="text-white">Bluetooth</strong>{' '}
                  hoặc bấm nút <strong className="text-white">Tìm thiết bị</strong>{' '}
                  bên dưới.
                </li>
                <li>
                  Chọn tên đồng hồ trong danh sách ghép đôi và bấm{' '}
                  <strong className="text-white">Ghép nối</strong> (bật quyền âm
                  thanh media để phát nhạc qua đồng hồ/tai nghe).
                </li>
              </ol>
            ) : (
              <ol className="text-[11px] text-zinc-300 leading-relaxed space-y-1 list-decimal list-inside bg-black/35 border border-white/10 rounded-xl p-2.5">
                <li>
                  Trên iPhone, mở{' '}
                  <strong className="text-white">Cài đặt → Bluetooth</strong> và
                  gạt bật.
                </li>
                <li>
                  Trên đồng hồ, bật <strong className="text-white">Bluetooth</strong>{' '}
                  để đồng hồ hiển thị trong mục{' '}
                  <strong className="text-white">Thiết bị khác</strong> trên iPhone.
                </li>
                <li>
                  Chạm vào tên đồng hồ → xác nhận mã ghép đôi → cho phép{' '}
                  <strong className="text-white">Âm thanh / Thông báo</strong>.
                </li>
              </ol>
            )}

            {/* Status message from Web Bluetooth */}
            {statusMsg && (
              <div
                className={`rounded-xl p-2 text-[10.5px] leading-snug flex items-start gap-1.5 border ${
                  statusMsg.type === 'ok'
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-amber-500/12 border-amber-400/35 text-amber-200'
                }`}
              >
                {statusMsg.type === 'ok' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <Bluetooth className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <span>{statusMsg.text}</span>
              </div>
            )}

            {/* Web Bluetooth Scan Button */}
            <button
              type="button"
              onClick={handleScanBluetooth}
              disabled={scanning}
              className="w-full h-9 rounded-xl bg-sky-500 text-black text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 active:scale-[0.98] transition disabled:opacity-60"
            >
              <BluetoothSearching
                className={`w-4 h-4 shrink-0 ${scanning ? 'animate-pulse' : ''}`}
              />
              <span>
                {scanning ? 'Đang tìm thiết bị...' : 'Tìm thiết bị Bluetooth'}
              </span>
            </button>

            {/* Native Android Bluetooth Settings shortcut inside APK */}
            {nativeBridge && (
              <button
                type="button"
                onClick={() => {
                  openNativeBluetoothSettings();
                }}
                className="w-full h-9 rounded-xl bg-white/10 border border-white/15 text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/15 active:scale-[0.98] transition"
              >
                <Settings className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                <span>Mở Cài đặt Bluetooth</span>
              </button>
            )}

            <button
              type="button"
              onClick={closeModal}
              className="w-full h-8 rounded-xl bg-zinc-800/90 text-zinc-200 text-[11.5px] font-semibold cursor-pointer hover:bg-zinc-700"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </>
  );
};
