import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, X, CheckCircle2, Share, PlusSquare, MoreVertical } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface MenuApkInstallButtonProps {
  onBeforeAction?: () => void;
}

function getApkConfig() {
  const env = import.meta.env;
  const rawUrl = typeof env.VITE_ANDROID_APK_URL === 'string' ? env.VITE_ANDROID_APK_URL.trim() : '';
  const version =
    typeof env.VITE_ANDROID_APK_VERSION === 'string' ? env.VITE_ANDROID_APK_VERSION.trim() : '';
  const fileSize =
    typeof env.VITE_ANDROID_APK_SIZE === 'string' ? env.VITE_ANDROID_APK_SIZE.trim() : '';

  let isConfigured = false;
  if (rawUrl && /\.apk(\?.*|#.*)?$/i.test(rawUrl)) {
    if (rawUrl.startsWith('/')) {
      isConfigured = true;
    } else {
      try {
        const parsed = new URL(rawUrl);
        isConfigured = parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        isConfigured = false;
      }
    }
  }

  return {
    apkUrl: isConfigured ? rawUrl : '',
    version,
    fileSize,
    isConfigured,
    fileName: version
      ? `LensMaster-Studio-${version.replace(/[^a-zA-Z0-9._-]/g, '')}.apk`
      : 'LensMaster-Studio.apk',
  };
}

const APK_INSTALL_STEPS = [
  'Download the APK.',
  'Open the downloaded APK.',
  'Allow installation from this source if Android requests permission.',
  'Tap Install.',
  'Open LensMaster Studio.',
];

export default function MenuApkInstallButton({ onBeforeAction }: MenuApkInstallButtonProps) {
  const apk = useMemo(() => getApkConfig(), []);
  const { isInstalled, canPromptNatively, isIOS, install, markInstalled } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  // Completely hide once installed (or running inside standalone app / APK WebView)
  if (isInstalled) return null;

  const triggerApkDownload = () => {
    if (!apk.isConfigured) return;
    const link = document.createElement('a');
    link.href = apk.apkUrl;
    link.setAttribute('download', apk.fileName);
    link.setAttribute('rel', 'noopener noreferrer');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClick = async () => {
    // 1. If a real hosted APK URL is configured, download it directly and show install guide
    if (apk.isConfigured) {
      triggerApkDownload();
      setModalOpen(true);
      onBeforeAction?.();
      return;
    }

    // 2. Otherwise trigger real native Android/Chrome app installation if available
    if (canPromptNatively) {
      const accepted = await install();
      if (accepted) {
        onBeforeAction?.();
      }
      return;
    }

    // 3. Fallback: show honest instructions (iOS Safari or manual browser install)
    setModalOpen(true);
    onBeforeAction?.();
  };

  const modal = modalOpen ? (
    <div
      className="fixed inset-0 z-[95] bg-[#071B3A]/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => setModalOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Install LensMaster Studio App"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E1EAF5] shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#071B3A] px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#087BFF]/20 border border-[#087BFF]/45 flex items-center justify-center shrink-0">
              <Smartphone className="h-4.5 w-4.5 text-[#80B8FF]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Install LensMaster Studio App
              </h3>
              <p className="text-[11px] text-[#B3D4FF] truncate">
                {apk.isConfigured
                  ? `Android APK${apk.version ? ` · ${apk.version}` : ''}${apk.fileSize ? ` · ${apk.fileSize}` : ''}`
                  : isIOS
                  ? 'Add to iPhone Home Screen'
                  : 'Install App on Mobile'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(false)}
            className="h-8 w-8 rounded-lg bg-[#0B2450] text-[#B3D4FF] hover:text-white flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
          {apk.isConfigured ? (
            <>
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EAF3FF] border border-[#B3D4FF] text-xs text-[#14233F]">
                <CheckCircle2 className="h-4 w-4 text-[#087BFF] shrink-0 mt-0.5" />
                <span>
                  APK download started. Follow these steps after the file finishes downloading:
                </span>
              </div>
              <ol className="space-y-2">
                {APK_INSTALL_STEPS.map((step, i) => (
                  <li
                    key={step}
                    className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#F5F8FC] border border-[#E1EAF5] text-xs text-[#14233F]"
                  >
                    <span className="h-5 w-5 rounded-full bg-[#071B3A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {i + 1}
                    </span>
                    <span className="leading-snug font-medium">{step}</span>
                  </li>
                ))}
              </ol>
              <a
                href={apk.apkUrl}
                download={apk.fileName}
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#071B3A] border border-[#087BFF] text-white text-xs font-bold hover:bg-[#0B2450] transition"
              >
                <Download className="h-4 w-4 text-[#3D98FF]" />
                <span>Download APK Again</span>
              </a>
            </>
          ) : isIOS ? (
            <div className="space-y-2.5 text-xs text-[#14233F]">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F5F8FC] border border-[#E1EAF5]">
                <Share className="h-4 w-4 text-[#087BFF] shrink-0" />
                <span>1. Safari me niche <strong>Share</strong> icon tap karein.</span>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F5F8FC] border border-[#E1EAF5]">
                <PlusSquare className="h-4 w-4 text-[#087BFF] shrink-0" />
                <span>2. <strong>Add to Home Screen</strong> select karke <strong>Add</strong> dabayein.</span>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 text-xs text-[#14233F]">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F5F8FC] border border-[#E1EAF5]">
                <MoreVertical className="h-4 w-4 text-[#087BFF] shrink-0" />
                <span>1. Browser ke top-right <strong>3 dots (⋮)</strong> menu ko open karein.</span>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F5F8FC] border border-[#E1EAF5]">
                <Download className="h-4 w-4 text-[#087BFF] shrink-0" />
                <span>2. <strong>Install app</strong> ya <strong>Add to Home screen</strong> tap karein.</span>
              </div>
              <p className="text-[11px] text-[#718096] px-1 leading-relaxed">
                Direct Android APK file link connect karne ke liye APK host hone ke baad{' '}
                <code className="px-1 py-0.5 rounded bg-[#EDF2F9] font-mono text-[10px]">
                  VITE_ANDROID_APK_URL
                </code>{' '}
                set kar sakte hain.
              </p>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => {
                markInstalled();
                setModalOpen(false);
              }}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#EAF3FF] border border-[#B3D4FF] text-[#071B3A] text-xs font-bold hover:bg-[#D5E8FF] transition"
            >
              Already Installed — Hide This Button
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#E1EAF5] text-xs font-semibold text-[#14233F] hover:bg-[#F5F8FC] transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="md:hidden pb-2 mb-2 border-b border-[#E1EAF5]">
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl bg-[#071B3A] border border-[#087BFF] text-white shadow-sm active:scale-[0.98] transition"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg bg-[#087BFF]/25 flex items-center justify-center shrink-0">
              <Download className="h-4 w-4 text-[#80B8FF]" />
            </span>
            <div className="min-w-0 text-left leading-tight">
              <span className="block text-xs font-bold text-white truncate">
                Install LensMaster Studio App
              </span>
              <span className="block text-[10px] text-[#B3D4FF] truncate">
                {apk.isConfigured
                  ? `Android APK${apk.version ? ` · ${apk.version}` : ''}`
                  : 'Install App on Phone'}
              </span>
            </div>
          </div>
        </button>
      </div>

      {modal && typeof document !== 'undefined' ? createPortal(modal, document.body) : null}
    </>
  );
}
