import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Smartphone,
  X,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Tag,
  Share,
  PlusSquare,
} from 'lucide-react';
import {
  getAndroidApkConfig,
  isRunningAsStandaloneApp,
  isAndroidDevice,
  isApkBannerDismissed,
  dismissApkBanner,
} from '../config/appDownload';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AndroidAppDownloadProps {
  variant: 'banner' | 'more-card';
  onBeforeModalOpen?: () => void;
}

const INSTALL_STEPS = [
  'Download the APK.',
  'Open the downloaded APK.',
  'Allow installation from this source if Android requests permission.',
  'Tap Install.',
  'Open LensMaster Studio.',
];

export default function AndroidAppDownload({
  variant,
  onBeforeModalOpen,
}: AndroidAppDownloadProps) {
  const apkConfig = useMemo(() => getAndroidApkConfig(), []);
  const { isInstallable, canPromptNatively, isIOS, install } = usePWAInstall();

  const [isStandalone, setIsStandalone] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [downloadTriggered, setDownloadTriggered] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    setIsStandalone(isRunningAsStandaloneApp());
    setIsAndroid(isAndroidDevice());
    if (variant === 'banner') {
      setDismissed(isApkBannerDismissed());
    }
  }, [variant]);

  useEffect(() => {
    if (!modalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalOpen]);

  // Never show repeated download prompts when already inside the installed app / APK WebView
  if (isStandalone) return null;
  if (variant === 'banner' && dismissed) return null;

  const triggerRealApkDownload = () => {
    if (!apkConfig.isConfigured) return;
    const link = document.createElement('a');
    link.href = apkConfig.apkUrl;
    link.setAttribute('download', apkConfig.fileName);
    link.setAttribute('rel', 'noopener noreferrer');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloadTriggered(true);
  };

  const handleInstallClick = () => {
    onBeforeModalOpen?.();
    if (apkConfig.isConfigured) {
      triggerRealApkDownload();
    } else {
      setDownloadTriggered(false);
    }
    setModalOpen(true);
  };

  const handleDismissBanner = () => {
    dismissApkBanner();
    setDismissed(true);
  };

  const handleWebAppInstall = async () => {
    if (canPromptNatively) {
      await install();
      setModalOpen(false);
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const hasMetadata = Boolean(apkConfig.version || apkConfig.fileSize);

  const modalContent = modalOpen ? (
    <div
      className="fixed inset-0 z-[95] bg-[#071B3A]/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => setModalOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-install-modal-title"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E1EAF5] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Midnight Blue Header */}
        <div className="bg-[#071B3A] px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-[#087BFF]/20 border border-[#087BFF]/45 flex items-center justify-center shrink-0">
              <Smartphone className="h-5 w-5 text-[#80B8FF]" />
            </div>
            <div className="min-w-0">
              <h3
                id="apk-install-modal-title"
                className="text-sm sm:text-base font-bold text-white leading-tight"
              >
                Install LensMaster Studio App
              </h3>
              <p className="text-[11px] text-[#B3D4FF] mt-0.5 truncate">
                Official Android App Package (APK)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(false)}
            className="h-8 w-8 rounded-lg bg-[#0B2450] text-[#B3D4FF] hover:text-white flex items-center justify-center shrink-0 transition"
            aria-label="Close installation instructions"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 overflow-y-auto space-y-4">
          {/* Status Notice */}
          {apkConfig.isConfigured ? (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EAF3FF] border border-[#B3D4FF]">
              <CheckCircle2 className="h-4 w-4 text-[#087BFF] shrink-0 mt-0.5" />
              <div className="min-w-0 text-xs text-[#14233F]">
                <p className="font-bold text-[#071B3A]">
                  {downloadTriggered
                    ? 'APK download started!'
                    : 'Ready to download Android APK'}
                </p>
                <p className="text-[#4A5B75] mt-0.5">
                  {isAndroid
                    ? 'Check your browser notifications or Downloads folder once the file finishes saving.'
                    : 'Transfer or open this APK on your Android device to install LensMaster Studio.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0 text-xs text-amber-900">
                <p className="font-bold">Android APK URL not configured yet</p>
                <p className="text-amber-800 mt-0.5 leading-relaxed">
                  No APK file is currently linked. After building and hosting the signed Android APK, set{' '}
                  <code className="px-1 py-0.5 rounded bg-amber-100 font-mono text-[11px]">
                    VITE_ANDROID_APK_URL
                  </code>{' '}
                  (and optional version/size variables) to enable direct download.
                </p>
              </div>
            </div>
          )}

          {/* Version & Size Badges */}
          {hasMetadata && (
            <div className="flex flex-wrap items-center gap-2">
              {apkConfig.version && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F8FC] border border-[#E1EAF5] text-[11px] font-semibold text-[#14233F]">
                  <Tag className="h-3 w-3 text-[#087BFF]" />
                  Version {apkConfig.version}
                </span>
              )}
              {apkConfig.fileSize && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F8FC] border border-[#E1EAF5] text-[11px] font-semibold text-[#14233F]">
                  <HardDrive className="h-3 w-3 text-[#087BFF]" />
                  {apkConfig.fileSize}
                </span>
              )}
            </div>
          )}

          {/* Exact 5-Step Installation Instructions */}
          <div>
            <p className="text-xs font-bold text-[#071B3A] mb-2.5">
              Android Installation Instructions
            </p>
            <ol className="space-y-2">
              {INSTALL_STEPS.map((step, index) => (
                <li
                  key={step}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#F5F8FC] border border-[#E1EAF5]"
                >
                  <span className="h-5 w-5 rounded-full bg-[#071B3A] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {index + 1}
                  </span>
                  <span className="text-xs font-medium text-[#14233F] leading-snug">
                    {step}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {/* Optional iOS Safari Inline Guide */}
          {showIOSGuide && (
            <div className="p-3 rounded-xl bg-[#EAF3FF] border border-[#B3D4FF] space-y-2 text-xs text-[#14233F]">
              <div className="flex items-center gap-2">
                <Share className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                <span>Tap <strong>Share</strong> in Safari.</span>
              </div>
              <div className="flex items-center gap-2">
                <PlusSquare className="h-3.5 w-3.5 text-[#087BFF] shrink-0" />
                <span>Tap <strong>Add to Home Screen</strong>.</span>
              </div>
            </div>
          )}

          {/* Modal Action Buttons */}
          <div className="space-y-2 pt-1">
            {apkConfig.isConfigured && (
              <a
                href={apkConfig.apkUrl}
                download={apkConfig.fileName}
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-3 rounded-xl bg-[#071B3A] border border-[#087BFF]/60 text-white text-sm font-bold hover:bg-[#0B2450] active:scale-[0.99] transition shadow-sm"
              >
                <Download className="h-4 w-4 text-[#3D98FF]" />
                <span>Download APK Again</span>
              </a>
            )}

            {isInstallable && !showIOSGuide && (
              <button
                type="button"
                onClick={handleWebAppInstall}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EAF3FF] border border-[#B3D4FF] text-[#071B3A] text-xs font-bold hover:bg-[#D5E8FF] transition"
              >
                <Smartphone className="h-4 w-4 text-[#087BFF]" />
                <span>
                  {isIOS ? 'Add to iPhone Home Screen' : 'Add Quick Web App to Home Screen'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E1EAF5] text-xs font-semibold text-[#14233F] hover:bg-[#F5F8FC] transition"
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
      {variant === 'banner' ? (
        <section
          aria-label="LensMaster Studio Android App"
          className="md:hidden relative overflow-hidden rounded-2xl bg-[#071B3A] border border-[#087BFF]/35 p-4 text-white shadow-md"
        >
          <button
            type="button"
            onClick={handleDismissBanner}
            className="absolute top-2.5 right-2.5 h-7 w-7 rounded-lg bg-[#0B2450] text-[#B3D4FF] hover:text-white flex items-center justify-center transition"
            aria-label="Dismiss app download card"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          <div className="flex items-start gap-3 pr-7">
            <div className="h-10 w-10 rounded-xl bg-[#087BFF]/20 border border-[#087BFF]/45 flex items-center justify-center shrink-0">
              <Smartphone className="h-5 w-5 text-[#80B8FF]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-tight font-display">
                LensMaster Studio Android App
              </p>
              <p className="text-[11px] text-[#B3D4FF] mt-0.5 leading-snug">
                Same studio data, bookings, and login — faster app access on Android.
              </p>
              {hasMetadata ? (
                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[10px] font-semibold text-[#80B8FF]">
                  {apkConfig.version && <span>Version {apkConfig.version}</span>}
                  {apkConfig.version && apkConfig.fileSize && <span aria-hidden="true">·</span>}
                  {apkConfig.fileSize && <span>{apkConfig.fileSize}</span>}
                </div>
              ) : !apkConfig.isConfigured ? (
                <p className="text-[10px] font-medium text-amber-300 mt-1.5">
                  APK link pending configuration
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={handleInstallClick}
            className="mt-3.5 w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#071B3A] border-2 border-[#087BFF] text-white text-sm font-bold hover:bg-[#0B2450] active:scale-[0.99] transition shadow-[0_0_0_1px_rgba(8,123,255,0.2)]"
          >
            <Download className="h-4 w-4 text-[#3D98FF] shrink-0" />
            <span>Install LensMaster Studio App</span>
          </button>
        </section>
      ) : (
        <div className="rounded-2xl bg-[#071B3A] border border-[#087BFF]/40 p-3.5 text-white shadow-sm space-y-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#087BFF]/20 border border-[#087BFF]/45 flex items-center justify-center shrink-0">
              <Smartphone className="h-4 w-4 text-[#80B8FF]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white leading-tight">
                Android App (APK)
              </p>
              <p className="text-[11px] text-[#B3D4FF] mt-0.5 leading-snug">
                Direct download & setup guide
              </p>
              {hasMetadata ? (
                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-semibold text-[#80B8FF]">
                  {apkConfig.version && <span>{apkConfig.version}</span>}
                  {apkConfig.version && apkConfig.fileSize && <span aria-hidden="true">·</span>}
                  {apkConfig.fileSize && <span>{apkConfig.fileSize}</span>}
                </div>
              ) : !apkConfig.isConfigured ? (
                <p className="text-[10px] font-medium text-amber-300 mt-1">
                  Configure APK URL after build
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={handleInstallClick}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#071B3A] border-2 border-[#087BFF] text-white text-xs sm:text-sm font-bold hover:bg-[#0B2450] active:scale-[0.99] transition shadow-sm"
          >
            <Download className="h-4 w-4 text-[#3D98FF] shrink-0" />
            <span>Install LensMaster Studio App</span>
          </button>
        </div>
      )}

      {modalContent && typeof document !== 'undefined'
        ? createPortal(modalContent, document.body)
        : null}
    </>
  );
}
