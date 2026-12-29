import React, { useState } from 'react';
import { Bluetooth, Smartphone, X } from 'lucide-react';
import {
  openNativeBluetoothSettings,
  requestAndroidPermissions,
} from '../utils/androidPermissions';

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

  const handleBluetoothClick = () => {
    requestAndroidPermissions();
    const openedNative = openNativeBluetoothSettings();
    if (!openedNative) {
      setOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleBluetoothClick}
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
          onClick={() => setOpen(false)}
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
                onClick={() => setOpen(false)}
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
                  Trên đồng hồ, mở{' '}
                  <strong className="text-white">Cài đặt → Bluetooth</strong> và
                  bật chế độ hiển thị.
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

            <button
              type="button"
              onClick={() => setOpen(false)}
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
